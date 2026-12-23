const CHANNEL = "Streaming_community_sito";
const FALLBACK = `https://t.me/s/${CHANNEL}`;

export default {
  async fetch(request, env, ctx) {
    const cache = caches.default;
    const cacheKey = new Request(`https://cache.local/scz-${CHANNEL}`);
    let targetUrl = null;

    const cached = await cache.match(cacheKey);
    if (cached) {
      targetUrl = await cached.text();
    }

    if (!targetUrl) {
      try {
        const res = await fetch(`https://t.me/s/${CHANNEL}`, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
          }
        });

        if (res.ok) {
          const html = await res.text();
          const text = html
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ")
            .replace(/\s+/g, " ");

          const matches = [...text.matchAll(/Nuovo:\s*(streamingcommunityz\.[a-z0-9-]+)/gi)];
          if (matches.length > 0) {
            const latestDomain = matches[matches.length - 1][1].toLowerCase();
            targetUrl = `https://${latestDomain}`;
          }
        }
      } catch (e) {}

      if (targetUrl) {
        const cacheRes = new Response(targetUrl, {
          headers: { "Cache-Control": "public, max-age=600" }
        });
        ctx.waitUntil(cache.put(cacheKey, cacheRes));
      }
    }

    if (!targetUrl) {
      return Response.redirect(FALLBACK, 302);
    }

    const incomingUrl = new URL(request.url);
    const dest = new URL(targetUrl);
    dest.pathname = incomingUrl.pathname;
    dest.search = incomingUrl.search;

    return Response.redirect(dest.toString(), 302);
  }
};
