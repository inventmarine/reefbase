const MEASUREMENT_ID = 'G-XF685SXN2S';
const ANALYTICS_TIMEOUT_MS = 1500;

function referrerHost(referrer) {
  try {
    const url = new URL(referrer);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      const host = url.hostname;
      // Omit IP literals, including private-network referrers.
      if (!host.startsWith('[') && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) return host;
    }
  } catch {
    // Direct requests and invalid referrers have no host to report.
  }
  return undefined;
}

function userAgentFamily(agent) {
  if (/curl\//i.test(agent)) return 'curl';
  if (/python-requests\/|python-urllib\/|httpx\//i.test(agent)) return 'Python';
  if (/Edg(?:A|iOS)?\//i.test(agent)) return 'Edge';
  if (/Firefox\/|FxiOS\//i.test(agent)) return 'Firefox';
  if (/Chrome\/|CriOS\//i.test(agent)) return 'Chrome';
  if (/Safari\//i.test(agent)) return 'Safari';
  return 'Other';
}

async function reportRequest(request, path, secret) {
  const url = new URL('https://www.google-analytics.com/mp/collect');
  url.search = new URLSearchParams({ measurement_id: MEASUREMENT_ID, api_secret: secret });
  const [first, second, session] = crypto.getRandomValues(new Uint32Array(3));

  const response = await fetch(url, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(ANALYTICS_TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: `${first + 1}.${second + 1}`,
      events: [{
        name: 'api_request',
        params: {
          path,
          referrer_host: referrerHost(request.headers.get('Referer')),
          user_agent_family: userAgentFamily(request.headers.get('User-Agent') || ''),
          country: request.cf?.country,
          engagement_time_msec: 1,
          session_id: session + 1,
        },
      }],
    }),
  });
  if (!response.ok) {
    console.error('ReefBase GA4 Measurement Protocol returned HTTP', response.status);
    return `skipped:ga-http-${response.status}`;
  }
  return 'sent';
}

async function analyticsStatus(request, response, pathname, secret) {
  if (request.method !== 'GET') return 'skipped:method';
  if (request.headers.get('Sec-Fetch-Site') === 'same-origin') return 'skipped:same-origin';
  if (!secret) return 'skipped:missing-secret';
  const isJson = response.ok && response.headers.get('Content-Type')?.includes('application/json');
  if (!isJson && response.status !== 304) return 'skipped:not-json';

  // Wait for the bounded GA call so the response header can report its HTTP result.
  try {
    return await reportRequest(request, pathname, secret);
  } catch {
    // Fetch errors can include the collector URL and API secret.
    console.error('ReefBase GA4 Measurement Protocol request failed');
    return 'skipped:ga-fetch-failed';
  }
}

export async function onRequest(context) {
  const response = await context.next();
  const { request, env } = context;
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith('/data/') || !pathname.endsWith('.json')) return response;

  const status = await analyticsStatus(request, response, pathname, env.GA_API_SECRET);
  const headers = new Headers(response.headers);
  headers.set('x-reefbase-analytics', status);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
