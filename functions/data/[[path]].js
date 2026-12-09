const MEASUREMENT_ID = 'G-XF685SXN2S';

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
  const [first, second] = crypto.getRandomValues(new Uint32Array(2));

  await fetch(url, {
    method: 'POST',
    redirect: 'error',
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
        },
      }],
    }),
  });
}

export async function onRequestGet(context) {
  const response = await context.next();
  const { request, env } = context;
  const { pathname } = new URL(request.url);
  const isJson = response.ok && response.headers.get('Content-Type')?.includes('application/json');

  if (env.GA_API_SECRET && pathname.startsWith('/data/') && pathname.endsWith('.json')
      && request.headers.get('Sec-Fetch-Site') !== 'same-origin'
      && (isJson || response.status === 304)) {
    // Analytics must never change the static response or log a URL containing the secret.
    context.waitUntil(reportRequest(request, pathname, env.GA_API_SECRET).catch(() => {}));
  }

  return response;
}
