/**
 * Custom error classes for better error handling and debugging
 */

import { ZodError } from "zod";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "PRICE_SERVICE_ERROR"
  | "IMPORT_ERROR"
  | "GMAIL_ERROR"
  | "DATABASE_ERROR"
  | "EXTERNAL_API_ERROR"
  | "CONFIGURATION_ERROR"
  | "UNKNOWN_ERROR"
  // Action-level codes (used by early-return server actions; translated client-side via the `errors` i18n namespace)
  | "ASSET_NOT_FOUND"
  | "ASSET_NO_EXTERNAL_PRICING"
  | "TRANSACTION_NOT_FOUND"
  | "GMAIL_NOT_CONNECTED"
  | "INVALID_API_KEY"
  | "INVALID_JSON"
  | "IMPORT_BATCH_NOT_FOUND"
  | "IMPORT_NOT_PREVIEW"
  | "OPERATION_FAILED"
  | "RATE_LIMITED";

/**
 * Base application error class
 */
export class AppError extends Error {
  public readonly timestamp: Date;

  constructor(
    message: string,
    public readonly code: ErrorCode,
    public readonly statusCode: number = 500,
    public readonly meta?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.timestamp = new Date();

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      meta: this.meta,
      timestamp: this.timestamp.toISOString(),
    };
  }
}

/**
 * Price service errors (EODHD API issues)
 */
export class PriceServiceError extends AppError {
  constructor(message: string, ticker?: string, originalError?: Error) {
    super(message, "PRICE_SERVICE_ERROR", 500, {
      ticker,
      originalError: originalError?.message,
    });
    this.name = "PriceServiceError";
  }
}

/**
 * Configuration errors (missing API keys, invalid settings)
 */
export class ConfigurationError extends AppError {
  constructor(message: string, configKey?: string) {
    super(message, "CONFIGURATION_ERROR", 500, { configKey });
    this.name = "ConfigurationError";
  }
}

/**
 * Type guard to check if an error is an AppError
 */
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/**
 * Safely extract error message from unknown error
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  return "An unexpected error occurred";
}

/**
 * Message that is safe to send to a client for `error`. AppError messages and
 * validation issues are written for people; any other error (database,
 * network, crypto, third-party API) may carry internal details such as SQL,
 * table names or upstream responses, so the client gets `fallback` and the
 * caller logs the original.
 */
export function clientErrorMessage(error: unknown, fallback: string): string {
  if (isAppError(error)) return error.message;
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return issue ? `${issue.path.join(".")}: ${issue.message}` : "Validation failed";
  }
  return fallback;
}

/** Thrown when a request has no authenticated user. */
export class UnauthorizedError extends AppError {
  constructor(message = "Not authenticated") {
    super(message, "UNAUTHORIZED", 401);
    this.name = "UnauthorizedError";
  }
}

/** Thrown when a record does not exist or does not belong to the user. */
export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, "NOT_FOUND", 404);
    this.name = "NotFoundError";
  }
}
