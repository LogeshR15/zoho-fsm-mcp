import dotenv from 'dotenv';

dotenv.config();

/**
 * Supported Zoho data centers. Each region maps to a top-level domain that is
 * used to build both the OAuth accounts endpoint and the FSM API base URL.
 */
export const SUPPORTED_REGIONS = ['com', 'eu', 'in', 'au', 'jp'] as const;
export type ZohoRegion = (typeof SUPPORTED_REGIONS)[number];

/**
 * Maps a region code to the TLD used by Zoho for that data center.
 * For most regions the code is the TLD (com, eu, in, au); Japan is `.jp`.
 */
const REGION_TLD: Record<ZohoRegion, string> = {
  com: 'com',
  eu: 'eu',
  in: 'in',
  au: 'com.au',
  jp: 'jp',
};

export interface AppConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  region: ZohoRegion;
  /** OAuth token endpoint, e.g. https://accounts.zoho.com/oauth/v2/token */
  accountsUrl: string;
  /** FSM REST base URL, e.g. https://fsm.zoho.com/fsm/v1 */
  apiBaseUrl: string;
  timeoutMs: number;
  maxRetries: number;
  cacheTtlMs: number;
  logLevel: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(
      `Missing required environment variable "${name}". ` +
        `Copy .env.example to .env and fill in your Zoho OAuth credentials.`,
    );
  }
  return value.trim();
}

function optionalNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseRegion(raw: string | undefined): ZohoRegion {
  const region = (raw ?? 'com').trim().toLowerCase();
  if (!SUPPORTED_REGIONS.includes(region as ZohoRegion)) {
    throw new Error(
      `Unsupported ZOHO_REGION "${region}". Supported regions: ${SUPPORTED_REGIONS.join(', ')}.`,
    );
  }
  return region as ZohoRegion;
}

let cached: AppConfig | undefined;

/**
 * Loads, validates, and caches the application configuration from the
 * environment. Throws a descriptive error if a required value is missing.
 */
export function loadConfig(): AppConfig {
  if (cached) return cached;

  const region = parseRegion(process.env.ZOHO_REGION);
  const tld = REGION_TLD[region];

  cached = {
    clientId: required('ZOHO_CLIENT_ID'),
    clientSecret: required('ZOHO_CLIENT_SECRET'),
    refreshToken: required('ZOHO_REFRESH_TOKEN'),
    region,
    accountsUrl: `https://accounts.zoho.${tld}/oauth/v2/token`,
    apiBaseUrl: `https://fsm.zoho.${tld}/fsm/v1`,
    timeoutMs: optionalNumber('FSM_TIMEOUT_MS', 30_000),
    maxRetries: optionalNumber('FSM_MAX_RETRIES', 3),
    cacheTtlMs: optionalNumber('FSM_CACHE_TTL_MS', 300_000),
    logLevel: (process.env.LOG_LEVEL ?? 'info').toLowerCase(),
  };

  return cached;
}

/** Test/utility hook to reset the cached config (not used at runtime). */
export function resetConfigCache(): void {
  cached = undefined;
}
