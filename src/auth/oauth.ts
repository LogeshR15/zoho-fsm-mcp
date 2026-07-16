import axios, { AxiosInstance } from 'axios';
import type { AppConfig } from '../utils/config.js';
import { logger } from '../utils/logger.js';
import { toFsmError } from '../utils/errors.js';

interface TokenResponse {
  access_token?: string;
  expires_in?: number; // seconds
  api_domain?: string;
  token_type?: string;
  error?: string;
}

/**
 * Manages the Zoho OAuth access token lifecycle using the refresh-token grant.
 *
 * Access tokens are short-lived (~1 hour). This manager caches the current
 * token, proactively refreshes it shortly before expiry, and de-duplicates
 * concurrent refreshes so a burst of API calls triggers only one token fetch.
 */
export class OAuthManager {
  private accessToken?: string;
  private expiresAt = 0;
  /** Guards against concurrent refreshes. */
  private inflight?: Promise<string>;
  private readonly http: AxiosInstance;

  /** Refresh this many milliseconds before the real expiry to avoid races. */
  private static readonly EXPIRY_SKEW_MS = 60_000;

  constructor(private readonly config: AppConfig) {
    this.http = axios.create({ timeout: config.timeoutMs });
  }

  /**
   * Returns a valid access token, refreshing it if missing or near expiry.
   * `forceRefresh` bypasses the cache — used after a 401 to recover from a
   * token that the server considers invalid before its cached expiry.
   */
  async getAccessToken(forceRefresh = false): Promise<string> {
    const stillValid = this.accessToken && Date.now() < this.expiresAt;
    if (!forceRefresh && stillValid) {
      return this.accessToken as string;
    }

    if (this.inflight) return this.inflight;

    this.inflight = this.refresh().finally(() => {
      this.inflight = undefined;
    });
    return this.inflight;
  }

  private async refresh(): Promise<string> {
    logger.debug('oauth.refresh.start', { region: this.config.region });
    try {
      const { data } = await this.http.post<TokenResponse>(this.config.accountsUrl, null, {
        params: {
          refresh_token: this.config.refreshToken,
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          grant_type: 'refresh_token',
        },
      });

      if (!data.access_token) {
        throw new Error(
          `OAuth refresh failed: ${data.error ?? 'no access_token returned'}. ` +
            `Verify ZOHO_CLIENT_ID/SECRET/REFRESH_TOKEN and ZOHO_REGION.`,
        );
      }

      this.accessToken = data.access_token;
      const ttlMs = (data.expires_in ?? 3600) * 1000;
      this.expiresAt = Date.now() + ttlMs - OAuthManager.EXPIRY_SKEW_MS;

      logger.info('oauth.refresh.done', { expiresInSec: data.expires_in ?? 3600 });
      return this.accessToken;
    } catch (error) {
      logger.error('oauth.refresh.error', { message: (error as Error).message });
      throw toFsmError(error);
    }
  }
}
