import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UnauthorizedError } from "@/lib/errors";

export type AuthUser = {
  id: string;
  email: string;
};

/**
 * User a request acts for when it was authenticated by other means than the
 * Supabase session cookie (the MCP endpoint's bearer tokens). Set only by
 * `runAsUser`, after the caller has verified the token.
 */
const delegatedUser = new AsyncLocalStorage<AuthUser>();

/**
 * Runs `fn` as `user`: inside it, `getCurrentUser` / `getUserId` return that
 * user instead of reading the session cookie, so server actions can be reused
 * by callers that authenticate with a token. The caller MUST have verified
 * that the request belongs to `user`.
 */
export function runAsUser<T>(user: AuthUser, fn: () => Promise<T>): Promise<T> {
  return delegatedUser.run(user, fn);
}

/**
 * Reads the user from the Supabase session cookie.
 * Deduplicated per request via React.cache() — multiple calls in the same
 * server render only hit Supabase once.
 */
const getSessionUser = cache(async (): Promise<AuthUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email!,
  };
});

/**
 * Gets the current authenticated user: the delegated user inside
 * `runAsUser`, otherwise the user of the session cookie.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  return delegatedUser.getStore() ?? getSessionUser();
}

/**
 * Requires authentication - redirects to login if not authenticated
 * Use this in protected pages and server actions
 */
export async function requireAuth(): Promise<AuthUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

/**
 * Gets the current user's ID
 * Throws an error if not authenticated (use in server actions)
 */
export async function getUserId(): Promise<string> {
  const user = await getCurrentUser();

  if (!user) {
    throw new UnauthorizedError();
  }

  return user.id;
}

/**
 * Signs out the current user
 */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
