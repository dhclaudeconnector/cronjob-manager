import { z } from "zod";
import { parseEnvJson, parseEnvString } from "./parseEnv.js";

/**
 * Central typed config. Every JSON-shaped ENV goes through parseEnv
 * (base64 → raw fallback) and is validated with zod, fail-fast at boot.
 */

const boolean = (v: string | undefined, def: boolean): boolean => {
  if (v === undefined) return def;
  return ["1", "true", "yes", "on"].includes(v.toLowerCase());
};

const numberOr = (v: string | undefined, def: number): number => {
  if (v === undefined || v === "") return def;
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
};

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  [k: string]: unknown;
}

export interface AppConfig {
  port: number;
  logLevel: string;
  logFormat: "json" | "pretty";

  apiSecret: string;
  tinyAuthEnabled: boolean;
  tinyAuthUsers: Record<string, string>;

  firebase: {
    dbUrl: string;
    authSecret?: string;
    serviceAccount?: ServiceAccount;
    /** which auth mode was resolved */
    mode: "service_account" | "auth_secret" | "none";
  };
  rtdbExecQueuePath: string;

  cronjobApiBase: string;

  exec: {
    handlersDir: string;
    allowed: string[];
    timeoutMs: number;
    concurrency: number;
    logPayload: boolean;
  };

  secretEncryptionKey?: string;
}

const tinyAuthUsersSchema = z.record(z.string(), z.string());
const execAllowedSchema = z.array(z.string());
const serviceAccountSchema = z.object({
  project_id: z.string(),
  client_email: z.string(),
  private_key: z.string(),
}).passthrough();

/**
 * Resolve FIREBASE auth. Priority: service account JSON > auth secret.
 * Missing both → fail-fast with a clear message.
 */
function resolveFirebase(env: NodeJS.ProcessEnv, opts: { allowNone: boolean }) {
  // Explicit escape hatch for local/dev/demo without any Firebase credentials.
  if ((env.RTDB_MODE ?? "").toLowerCase() === "memory") {
    return { dbUrl: env.FIREBASE_DB_URL ?? "http://localhost:9000", mode: "none" as const };
  }

  const dbUrl = env.FIREBASE_DB_URL;
  if (!dbUrl) {
    if (opts.allowNone) {
      return { dbUrl: "http://localhost:9000", mode: "none" as const };
    }
    throw new Error("FIREBASE_DB_URL is required");
  }

  const saRaw = env.FIREBASE_SERVICE_ACCOUNT;
  if (saRaw && saRaw.trim() !== "") {
    const parsed = serviceAccountSchema.parse(
      parseEnvJson("FIREBASE_SERVICE_ACCOUNT", saRaw),
    );
    return { dbUrl, serviceAccount: parsed as ServiceAccount, mode: "service_account" as const };
  }

  const authSecret = env.FIREBASE_AUTH_SECRET;
  if (authSecret && authSecret.trim() !== "") {
    return { dbUrl, authSecret, mode: "auth_secret" as const };
  }

  if (opts.allowNone) {
    return { dbUrl, mode: "none" as const };
  }
  throw new Error(
    "Firebase auth missing: provide FIREBASE_SERVICE_ACCOUNT (preferred) or FIREBASE_AUTH_SECRET",
  );
}

export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
  opts: { allowNone?: boolean } = {},
): AppConfig {
  const allowNone = opts.allowNone ?? env.NODE_ENV === "test";

  const apiSecret = env.API_SECRET ?? (allowNone ? "test-secret" : "");
  if (!apiSecret) {
    throw new Error("API_SECRET is required for all /api calls");
  }

  const tinyAuthEnabled = boolean(env.TINYAUTH_ENABLED, true);
  let tinyAuthUsers: Record<string, string> = {};
  if (env.TINYAUTH_USERS && env.TINYAUTH_USERS.trim() !== "") {
    tinyAuthUsers = tinyAuthUsersSchema.parse(
      parseEnvJson("TINYAUTH_USERS", env.TINYAUTH_USERS),
    );
  }

  let execAllowed: string[] = [];
  if (env.EXEC_ALLOWED && env.EXEC_ALLOWED.trim() !== "") {
    execAllowed = execAllowedSchema.parse(parseEnvJson("EXEC_ALLOWED", env.EXEC_ALLOWED));
  }

  const fb = resolveFirebase(env, { allowNone });

  const logFormat = (env.LOG_FORMAT === "json" ? "json" : env.LOG_FORMAT === "pretty" ? "pretty" : "json") as
    | "json"
    | "pretty";

  return {
    port: numberOr(env.PORT, 8080),
    logLevel: env.LOG_LEVEL ?? "info",
    logFormat,

    apiSecret,
    tinyAuthEnabled,
    tinyAuthUsers,

    firebase: fb,
    rtdbExecQueuePath: env.RTDB_EXEC_QUEUE_PATH ?? "/exec-queue",

    cronjobApiBase: env.CRONJOB_API_BASE ?? "https://api.cron-job.org",

    exec: {
      handlersDir: env.EXEC_HANDLERS_DIR ?? "./handlers",
      allowed: execAllowed,
      timeoutMs: numberOr(env.EXEC_TIMEOUT_MS, 30000),
      concurrency: numberOr(env.EXEC_CONCURRENCY, 3),
      logPayload: boolean(env.EXEC_LOG_PAYLOAD, false),
    },

    secretEncryptionKey: env.SECRET_ENCRYPTION_KEY || undefined,
  };
}

export type { AppConfig as Config };
