// Small layer over McpServer.registerTool shared by every tool module:
// - runs the handler as the authenticated user (so server actions, which read
//   the user through getUserId(), work unchanged);
// - turns the handler's return value into a JSON text result;
// - turns thrown errors and failed ActionResults into tool errors the model
//   can read, instead of protocol errors.

import { z } from "zod";
import type {
  McpServer,
  StandardSchemaWithJSON,
  ToolAnnotations,
} from "@modelcontextprotocol/server";
import { runAsUser, type AuthUser } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-utils";
import { RateLimitError } from "@/lib/rate-limit";
import { clientErrorMessage } from "@/lib/errors";

/** Error whose message is meant for the model (bad input, not found, ...). */
export class ToolError extends Error {}

export interface ToolContext {
  server: McpServer;
  user: AuthUser;
}

type ObjectSchema = z.ZodObject<z.ZodRawShape>;

interface ToolConfig<S extends ObjectSchema> {
  title: string;
  description: string;
  inputSchema: S;
  annotations?: ToolAnnotations;
}

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

/** Rounds floats so results are not padded with binary noise (0.1 + 0.2). */
function roundNumbers(_key: string, value: unknown): unknown {
  if (typeof value === "number" && !Number.isInteger(value) && Number.isFinite(value)) {
    return Math.round(value * 1e6) / 1e6;
  }
  return value;
}

export function jsonResult(data: unknown): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data ?? { ok: true }, roundNumbers) }],
  };
}

export function errorResult(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

export function defineTool<S extends ObjectSchema>(
  ctx: ToolContext,
  name: string,
  config: ToolConfig<S>,
  run: (args: z.infer<S>) => Promise<unknown>
): void {
  // The SDK's overloads cannot infer a generic schema type; the schema is a
  // Standard Schema either way, and `args` is the output of that schema.
  const inputSchema: StandardSchemaWithJSON = config.inputSchema;
  ctx.server.registerTool(name, { ...config, inputSchema }, async (args) => {
    try {
      const data = await runAsUser(ctx.user, () => run(args as z.infer<S>));
      return jsonResult(data);
    } catch (error) {
      if (error instanceof ToolError || error instanceof RateLimitError) {
        return errorResult(error.message);
      }
      if (error instanceof z.ZodError) {
        const issue = error.issues[0];
        return errorResult(
          issue ? `Invalid input: ${issue.path.join(".")}: ${issue.message}` : "Invalid input"
        );
      }
      console.error(`[mcp] Tool ${name} failed:`, error);
      return errorResult(clientErrorMessage(error, `${name} failed because of an internal error.`));
    }
  });
}

/** Returns the data of a successful ActionResult, or throws its error. */
export function unwrap<T>(result: ActionResult<T>): T {
  if (!result.success) throw new ToolError(result.error);
  return result.data;
}

// ----- Input helpers ------------------------------------------------------

export const dayString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD format")
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), "Not a valid date");

/**
 * Local midnight of a YYYY-MM-DD day: the shape the app's forms hand to the
 * server actions, which normalize it with toUtcMidnight().
 */
export function localDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** UTC midnight of a YYYY-MM-DD day, for @db.Date columns and filters. */
export function utcDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** Number → plain decimal string, as the transaction/wallet validators expect. */
export function decimalString(n: number, maxDecimals = 8): string {
  const fixed = n.toFixed(maxDecimals);
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
}

export function toDay(date: Date): string {
  return date.toISOString().split("T")[0];
}

// ----- Series sampling ----------------------------------------------------

export const granularitySchema = z.enum(["daily", "weekly", "monthly"]);
export type Granularity = z.infer<typeof granularitySchema>;

function bucketOf(date: string, granularity: Granularity): string {
  if (granularity === "daily") return date;
  if (granularity === "monthly") return date.slice(0, 7);
  // Weeks starting on Monday, counted from the epoch.
  const days = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return String(Math.floor((days + 3) / 7));
}

/**
 * Keeps the last point of each day/week/month of an ascending series, so long
 * histories fit in a tool result. The last point of the series is always kept.
 */
export function sampleSeries<T extends { date: string }>(
  points: T[],
  granularity: Granularity
): T[] {
  if (granularity === "daily") return points;
  const out: T[] = [];
  for (let i = 0; i < points.length; i++) {
    const next = points[i + 1];
    if (!next || bucketOf(next.date, granularity) !== bucketOf(points[i].date, granularity)) {
      out.push(points[i]);
    }
  }
  return out;
}
