export default async () => {
  const secret = Netlify.env.get("RELAY_SECRET");
  return new Response(JSON.stringify({
    ok: true,
    service: "agnes-api-relay",
    secretConfigured: Boolean(secret && secret.length >= 32)
  }), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
};
