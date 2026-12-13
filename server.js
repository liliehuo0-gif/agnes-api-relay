'use strict';

const http = require('node:http');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 10000);
const RELAY_SECRET = process.env.RELAY_SECRET || '';
const UPSTREAM_URL = 'https://apihub.agnes-ai.com/v1/images/generations';
const MAX_BODY_BYTES = 90 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 90_000;

function sameSecret(a, b) {
  if (!a || !b) return false;
  const aa = Buffer.from(String(a), 'utf8');
  const bb = Buffer.from(String(b), 'utf8');
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'agnes-image-api-relay',
      upstream: 'apihub.agnes-ai.com',
      secretConfigured: Boolean(RELAY_SECRET)
    });
  }

  if (req.method !== 'POST' || url.pathname !== '/v1/images/generations') {
    return sendJson(res, 404, { error: 'Not found' });
  }

  if (RELAY_SECRET.length < 32) {
    return sendJson(res, 503, { error: 'Relay is not configured: RELAY_SECRET must be at least 32 characters.' });
  }

  if (!sameSecret(req.headers['x-relay-secret'], RELAY_SECRET)) {
    return sendJson(res, 401, { error: 'Unauthorized relay request' });
  }

  const apiKey = String(req.headers['x-agnes-api-key'] || '');
  if (!apiKey || apiKey.length > 2048 || /[\r\n]/.test(apiKey)) {
    return sendJson(res, 400, { error: 'Missing or invalid Agnes API key header' });
  }

  const contentType = String(req.headers['content-type'] || '');
  if (!contentType.toLowerCase().includes('application/json')) {
    return sendJson(res, 415, { error: 'Content-Type must be application/json' });
  }

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return sendJson(res, error.statusCode || 400, { error: error.statusCode === 413 ? 'Request body too large' : 'Unable to read request body' });
  }

  // Only a fixed Agnes endpoint is allowed. This service is not an open proxy.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await fetch(UPSTREAM_URL, {
      method: 'POST',
      headers: {
        'authorization': `Bearer ${apiKey}`,
        'content-type': 'application/json',
        'accept': 'application/json, text/plain, */*'
      },
      body,
      redirect: 'manual',
      signal: controller.signal
    });

    const headers = {
      'content-type': upstream.headers.get('content-type') || 'application/octet-stream',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-agnes-upstream-host': 'apihub.agnes-ai.com',
      'x-agnes-upstream-status': String(upstream.status)
    };
    const serverHeader = upstream.headers.get('server');
    const cfRay = upstream.headers.get('cf-ray');
    const retryAfter = upstream.headers.get('retry-after');
    if (serverHeader) headers['x-agnes-server'] = serverHeader;
    if (cfRay) headers['x-agnes-cf-ray'] = cfRay;
    if (retryAfter) headers['x-agnes-retry-after'] = retryAfter;

    res.writeHead(upstream.status, headers);
    if (upstream.body) {
      const bytes = Buffer.from(await upstream.arrayBuffer());
      res.end(bytes);
    } else {
      res.end();
    }
  } catch (error) {
    const timedOut = error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    sendJson(res, 502, {
      error: timedOut ? 'Agnes upstream request timed out after 90 seconds.' : 'Could not reach Agnes upstream.',
      code: timedOut ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_NETWORK_ERROR'
    });
  } finally {
    clearTimeout(timeout);
  }
});

server.requestTimeout = 120_000;
server.headersTimeout = 125_000;
server.keepAliveTimeout = 5_000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Agnes relay listening on 0.0.0.0:${PORT}`);
});
