// This project's approved production origin is intentionally independent of
// NEXT_PUBLIC_SITE_URL: a stale build-time value must never send users locally.
export const PRODUCTION_AUTH_ORIGIN =
  "https://samra-funny-study-semester-project.vercel.app";

type AuthOriginEnvironment = {
  NODE_ENV?: string;
  VERCEL?: string;
  VERCEL_ENV?: string;
  VERCEL_URL?: string;
  VERCEL_BRANCH_URL?: string;
};

function previewOrigin(host: string | undefined) {
  // Only exact platform-provided deployment names, never all *.vercel.app hosts.
  return host && /^[a-z0-9-]+\.vercel\.app$/i.test(host)
    ? `https://${host.toLowerCase()}` : null;
}

export function getAuthOrigin(
  request: Request,
  environment: AuthOriginEnvironment = process.env
): string {
  const requestUrl = new URL(request.url);
  const isDeployed = environment.VERCEL === "1" ||
    environment.VERCEL_ENV === "production" || environment.VERCEL_ENV === "preview";

  // Trust the actual loopback request only in local development/test, never a
  // forwarded localhost header or a deployed server's internal request URL.
  if (!isDeployed && environment.NODE_ENV !== "production" &&
      ["http:", "https:"].includes(requestUrl.protocol) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(requestUrl.hostname) &&
      !requestUrl.username && !requestUrl.password) {
    return requestUrl.origin;
  }

  // Production aliases all return to the stable, already-permitted domain.
  if (environment.VERCEL_ENV !== "preview") return PRODUCTION_AUTH_ORIGIN;

  const deploymentOrigin = previewOrigin(environment.VERCEL_URL);
  const branchOrigin = previewOrigin(environment.VERCEL_BRANCH_URL);
  const allowed = new Set([PRODUCTION_AUTH_ORIGIN, deploymentOrigin, branchOrigin]);
  const forwardedHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const forwardedProtocol = request.headers.get("x-forwarded-proto") ?? "https";
  if (forwardedHost && /^[a-z0-9.-]+(?::443)?$/i.test(forwardedHost) &&
      forwardedProtocol === "https") {
    try {
      const origin = new URL(`https://${forwardedHost}`).origin;
      if (allowed.has(origin)) return origin;
    } catch {
      // Malformed hosts (including invalid numeric IPs) use the safe fallback.
    }
  }
  if (requestUrl.protocol === "https:" && !requestUrl.username && !requestUrl.password &&
      allowed.has(requestUrl.origin)) return requestUrl.origin;

  // Unknown hosts and malformed headers cannot become redirect destinations.
  return deploymentOrigin ?? PRODUCTION_AUTH_ORIGIN;
}
