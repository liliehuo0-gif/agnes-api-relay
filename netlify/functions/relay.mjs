export default async (request) => {
  const relaySecret = Netlify.env.get("RELAY_SECRET");
  if (!relaySecret || relaySecret.length < 32) {
    return new Response("Relay secret is not configured", { status: 503 });
  }

  if (request.method !== "POST") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "allow": "POST" }
    });
  }

  if (request.headers.get("x-relay-secret") !== relaySecret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const apiKey = request.headers.get("x-agnes-api-key");
  if (!apiKey) {
    return new Response("Missing x-agnes-api-key", { status: 400 });
  }

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > 4.5 * 1024 * 1024) {
    return new Response("Request body too large (4.5 MiB limit)", { status: 413 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON body", { status: 400 });
  }

  if (!body || typeof body !== "object" || !body.prompt || !body.model) {
    return new Response("JSON body must include prompt and model", { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55000);

  try {
    const upstream = await fetch("https://apihub.agnes-ai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "authorization": `Bearer ${apiKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    const headers = new Headers();
    const contentType = upstream.headers.get("content-type");
    if (contentType) headers.set("content-type", contentType);
    for (const name of ["server", "cf-ray", "retry-after"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set("cache-control", "no-store");
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    const timedOut = error?.name === "AbortError";
    return new Response(timedOut ? "Agnes upstream timed out after 55 seconds" : "Relay upstream request failed", {
      status: timedOut ? 504 : 502
    });
  } finally {
    clearTimeout(timer);
  }
};
