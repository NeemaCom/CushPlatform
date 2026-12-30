const MONO_API_ROOT = "https://api.withmono.com";

export type MonoEnvironment = "live" | "sandbox";

export interface MonoRuntimeSettings {
  environment: MonoEnvironment;
  secretKey: string | null;
}

export function resolveMonoSettings(
  runtimeEnvironment: string | undefined = process.env.NODE_ENV,
  variables: NodeJS.ProcessEnv = process.env,
): MonoRuntimeSettings {
  const environment: MonoEnvironment = runtimeEnvironment === "production" ? "live" : "sandbox";
  const configuredKey = environment === "live"
    ? variables.MONO_LIVE_SECRET_KEY
    : variables.MONO_SANDBOX_SECRET_KEY;
  const secretKey = configuredKey?.trim();

  return {
    environment,
    secretKey: secretKey || null,
  };
}

export class MonoNotConfiguredError extends Error {
  constructor() {
    super("Mono is not configured on the server.");
    this.name = "MonoNotConfiguredError";
  }
}

export type MonoRequestFailureKind = "transport" | "http" | "invalid_json";

export class MonoRequestError extends Error {
  constructor(
    readonly status: number,
    readonly endpoint: string,
    readonly failureKind: MonoRequestFailureKind,
    readonly providerStatus?: number,
    readonly providerRequestId?: string,
  ) {
    super("Mono could not complete the request.");
    this.name = "MonoRequestError";
  }
}

function diagnosticEndpoint(path: string): string {
  const pathname = path.split("?", 1)[0];
  return pathname
    .replace(/(\/v2\/accounts\/)[^/]+/g, "$1:accountId")
    .slice(0, 128);
}

function providerRequestId(response: Response): string | undefined {
  for (const header of ["x-request-id", "request-id", "x-correlation-id", "x-amzn-requestid"]) {
    const candidate = response.headers.get(header)?.trim();
    if (candidate && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

export class MonoClient {
  constructor(
    private readonly secretKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!secretKey.trim()) throw new MonoNotConfiguredError();
  }

  async request<T>(
    path: string,
    options: {
      method?: "GET" | "POST";
      body?: unknown;
      query?: Record<string, string>;
    } = {},
  ): Promise<T> {
    const url = new URL(`${MONO_API_ROOT}${path}`);
    const endpoint = diagnosticEndpoint(path);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      url.searchParams.set(key, value);
    }

    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: options.method ?? "GET",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "mono-sec-key": this.secretKey,
        },
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new MonoRequestError(503, endpoint, "transport");
    }

    if (!response.ok) {
      // Deliberately discard Mono's response body: it can contain identity or
      // financial details and must not reach application logs or clients.
      throw new MonoRequestError(
        response.status,
        endpoint,
        "http",
        response.status,
        providerRequestId(response),
      );
    }

    try {
      return await response.json() as T;
    } catch {
      throw new MonoRequestError(
        502,
        endpoint,
        "invalid_json",
        response.status,
        providerRequestId(response),
      );
    }
  }
}

export function getMonoClient(): MonoClient {
  const { secretKey } = resolveMonoSettings();
  if (!secretKey) throw new MonoNotConfiguredError();
  return new MonoClient(secretKey);
}

export function getMonoCallbackUrl(): string | null {
  const configuredUrl = process.env.MONO_REDIRECT_URL;
  if (!configuredUrl) return null;
  try {
    const url = new URL(configuredUrl);
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") return null;
    if (url.username || url.password || url.hash) return null;
    return url.toString();
  } catch {
    return null;
  }
}
