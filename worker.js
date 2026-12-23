const CHANNEL = "Streaming_community_sito";
const FALLBACK = `https://t.me/s/${CHANNEL}`;
const CACHE_TTL_SECONDS = 900; // 15 minuti: riduce le fetch verso Telegram per 6 utenti

const BASE_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "private, no-store, max-age=0"
};

function buildRedirectHeaders(location) {
  return new Headers({
    ...BASE_HEADERS,
    Location: location
  });
}

export default {
  async fetch(request, env, ctx) {
    const incomingUrl = new URL(request.url);

    // Risposta neutra ai bot/crawler che cercano robots.txt
    if (incomingUrl.pathname === "/robots.txt") {
      return new Response("User-agent: *\nDisallow: /\n", {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow, noarchive"
        }
      });
    }

    // Evita di far eseguire scraping/redirect su richieste di favicon o asset comuni
    if (incomingUrl.pathname === "/favicon.ico") {
      return new Response(null, {
        status: 204,
        headers: BASE_HEADERS
      });
    }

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
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept-Language": "it-IT,it;q=0.9,en;q=0.8"
          },
          cf: {
            cacheTtl: CACHE_TTL_SECONDS,
            cacheEverything: false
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
      } catch (e) {
        // In caso di errore di rete non espone dettagli
      }

      if (targetUrl) {
        const cacheRes = new Response(targetUrl, {
          headers: {
            "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}`
          }
        });
        ctx.waitUntil(cache.put(cacheKey, cacheRes));
      }
    }

    if (!targetUrl) {
      // Se Telegram non risponde, meglio 404/503 neutro o fallback solo se ti serve davvero
      return new Response(null, {
        status: 503,
        headers: {
          ...BASE_HEADERS,
          "Retry-After": "300"
        }
      });
    }

    const dest = new URL(targetUrl);
    dest.pathname = incomingUrl.pathname;
    dest.search = incomingUrl.search;

    return new Response(null, {
      status: 302,
      headers: buildRedirectHeaders(dest.toString())
    });
  }
};
