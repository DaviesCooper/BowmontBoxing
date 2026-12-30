import * as oidc from 'openid-client';
import { ApiConfig } from '../Configuration/ApiConfig.js';
import type { SsoProvider } from '../Database/Tables/AccountTables.js';

/** What a provider says about the person who signed in. */
export interface SsoIdentity {
  provider: SsoProvider;
  subject: string;
  email: string | null;
  /** True only if the provider can be trusted that the person owns the email. */
  isEmailVerified: boolean;
  fullName: string | null;
}

/** The values the browser must bring back, which tie the callback to the browser that started. */
export interface SsoChecks {
  state: string;
  nonce: string;
  codeVerifier: string;
}

export interface SsoProviderSettings {
  issuer: string;
  clientId: string;
  clientSecret: string;
}

/** "common" accepts personal Microsoft accounts as well as work and school ones. */
const ISSUERS: Record<SsoProvider, string> = {
  google: 'https://accounts.google.com',
  microsoft: 'https://login.microsoftonline.com/common/v2.0',
};

function configuredProviders(): Partial<Record<SsoProvider, SsoProviderSettings>> {
  const { google, microsoft } = ApiConfig.SsoConfig.CLIENTS;
  return {
    ...(google && { google: { issuer: ISSUERS.google, ...google } }),
    ...(microsoft && { microsoft: { issuer: ISSUERS.microsoft, ...microsoft } }),
  };
}

/** Signs people in with Google and Microsoft, through OpenID Connect with PKCE. */
export class SsoClient {
  private readonly discovered = new Map<SsoProvider, Promise<oidc.Configuration>>();

  constructor(
    private readonly settings = configuredProviders(),
    private readonly discoveryOptions?: oidc.DiscoveryRequestOptions,
  ) {}

  /** The providers that have a client id. */
  get providers(): SsoProvider[] {
    return (Object.keys(ISSUERS) as SsoProvider[]).filter((provider) => this.settings[provider]);
  }

  /** Where to send the browser, and what it must bring back. */
  async start(provider: SsoProvider): Promise<{ url: string; checks: SsoChecks }> {
    const config = await this.discover(provider);
    const checks: SsoChecks = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      codeVerifier: oidc.randomPKCECodeVerifier(),
    };
    const url = oidc.buildAuthorizationUrl(config, {
      redirect_uri: this.redirectUrl(provider),
      scope: 'openid email profile',
      state: checks.state,
      nonce: checks.nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(checks.codeVerifier),
      code_challenge_method: 'S256',
      // Ask which account to use, so a shared computer does not pick one silently.
      prompt: 'select_account',
    });
    return { url: url.href, checks };
  }

  /** Finish signing in. `query` is the query string the provider sent the browser back with. */
  async finish(provider: SsoProvider, query: string, checks: SsoChecks): Promise<SsoIdentity> {
    const config = await this.discover(provider);
    const callbackUrl = new URL(this.redirectUrl(provider));
    callbackUrl.search = query;
    const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
      expectedState: checks.state,
      expectedNonce: checks.nonce,
      pkceCodeVerifier: checks.codeVerifier,
      idTokenExpected: true,
    });
    const claims = tokens.claims()!;
    return {
      provider,
      subject: claims.sub,
      email: typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : null,
      // Microsoft does not promise that this email is right: an organization's admin can
      // set it to anyone's address. Trusting it would let them into that person's account.
      isEmailVerified: provider === 'google' && claims.email_verified === true,
      fullName: typeof claims.name === 'string' ? claims.name.trim().slice(0, 100) || null : null,
    };
  }

  private redirectUrl(provider: SsoProvider): string {
    return `${ApiConfig.SsoConfig.REDIRECT_URL_BASE}/${provider}/callback`;
  }

  private discover(provider: SsoProvider): Promise<oidc.Configuration> {
    const settings = this.settings[provider];
    if (!settings) throw new Error(`${provider} sign-in is not configured`);
    let config = this.discovered.get(provider);
    if (!config) {
      config = oidc
        .discovery(
          new URL(settings.issuer),
          settings.clientId,
          settings.clientSecret,
          undefined,
          this.discoveryOptions,
        )
        .catch((error: unknown) => {
          this.discovered.delete(provider);
          throw error;
        });
      this.discovered.set(provider, config);
    }
    return config;
  }
}
