import { clerkClient, getAuth } from "@clerk/express";
import type { Request } from "express";
import { pool } from "@workspace/db";
import type { ProviderAccess, ProviderApplicationInput } from "@workspace/api-zod";
import { IftarError, type ProviderScope } from "./iftar-store";

export function requireProviderAccount(req: Request): string {
  if (!process.env.CLERK_SECRET_KEY || !process.env.CLERK_PUBLISHABLE_KEY) {
    throw new IftarError(503, "Provider sign-in is not available right now.");
  }
  const auth = getAuth(req);
  if (!auth.userId) throw new IftarError(401, "Sign in to access the provider workspace.");
  return auth.userId;
}

export async function providerAccess(accountId: string): Promise<ProviderAccess> {
  const { rows: [row] } = await pool.query<{
    status: ProviderAccess["status"]; id: string | null; name: string | null;
  }>(`
    SELECT a.status, p.id, p.name FROM iftar_provider_applications a
    LEFT JOIN iftar_providers p ON p.id = a.provider_id AND NOT p.demo
    WHERE a.account_id = $1
  `, [accountId]);
  if (!row) return { status: "NOT_APPLIED", provider: null };
  if (row.status === "APPROVED" && (!row.id || !row.name)) {
    throw new IftarError(403, "This account is not assigned to a live provider.");
  }
  return { status: row.status, provider: row.id && row.name ? { id: row.id, name: row.name } : null };
}

export async function requireLiveProvider(req: Request): Promise<ProviderScope> {
  const access = await providerAccess(requireProviderAccount(req));
  if (access.status !== "APPROVED" || !access.provider) {
    throw new IftarError(403, "Approved provider access is required.");
  }
  return { ...access.provider, demo: false };
}

export async function applyForAccess(accountId: string, input: ProviderApplicationInput): Promise<ProviderAccess> {
  const user = await clerkClient.users.getUser(accountId);
  const email = user.emailAddresses.find((address) =>
    address.id === user.primaryEmailAddressId && address.verification?.status === "verified",
  );
  if (!email) throw new IftarError(403, "Verify your primary email before requesting provider access.");
  const result = await pool.query(`
    INSERT INTO iftar_provider_applications (account_id, email, organisation, details)
    VALUES ($1, $2, $3, $4) ON CONFLICT (account_id) DO NOTHING
  `, [accountId, email.emailAddress, input.organisation, input.details]);
  if (!result.rowCount) throw new IftarError(409, "This account has already submitted an application.");
  return { status: "PENDING", provider: null };
}
