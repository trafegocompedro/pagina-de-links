// Porta de entrada do site: decide o que cada endereço mostra e põe os cabeçalhos de segurança em tudo.

import { BASE, RespostaErro, naoEncontrado, rotaAdmin } from "./admin";
import type { Env } from "./auth";
import { botoesAtivos, config } from "./dados";
import { CSP_PUBLICA, paginaPublica } from "./publico";

const CSP_ADMIN = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
].join("; ");

const CSP_SIMPLES = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

function local(url: URL): boolean {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

function comCabecalhos(res: Response, url: URL, tipo: "publico" | "admin" | "simples" | "arquivo"): Response {
  const r = new Response(res.body, res);
  const h = r.headers;
  if (url.protocol === "https:") h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.delete("X-Powered-By");
  if (tipo === "admin") {
    h.set("Content-Security-Policy", CSP_ADMIN);
    // "same-origin": nada vaza para fora, e o navegador continua dizendo a origem nos formulários do próprio admin
    // (com "no-referrer" ele manda Origin: null e a trava contra pedido falso recusaria quem administra a página).
    h.set("Referrer-Policy", "same-origin");
    h.set("Cache-Control", "no-store");
    h.set("X-Robots-Tag", "noindex, nofollow");
    h.set("Cross-Origin-Resource-Policy", "same-origin");
  } else if (tipo === "publico") {
    h.set("Content-Security-Policy", CSP_PUBLICA);
    h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  } else if (tipo === "simples") {
    h.set("Content-Security-Policy", CSP_SIMPLES);
    h.set("Referrer-Policy", "strict-origin-when-cross-origin");
    if (!h.has("Cache-Control")) h.set("Cache-Control", "no-store");
  } else {
    h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  }
  return r;
}

function chaveCache(url: URL): Request {
  return new Request(`${url.origin}/?cache=pagina-v1`);
}

async function paginaComCache(env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default;
  const chave = chaveCache(url);
  const guardada = await cache.match(chave);
  if (guardada) return guardada;

  const [botoes, c] = await Promise.all([botoesAtivos(env), config(env)]);
  const res = new Response(paginaPublica(botoes, c, url.origin), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // A cópia fica 60 segundos na borda da Cloudflare; o navegador sempre confere de novo.
      "Cache-Control": "public, max-age=60",
    },
  });
  ctx.waitUntil(cache.put(chave, res.clone()));
  return res;
}

async function atender(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);

  // Sempre HTTPS e sempre o domínio sem www.
  if (!local(url)) {
    if (url.protocol === "http:" || url.hostname.startsWith("www.")) {
      const destino = new URL(url);
      destino.protocol = "https:";
      destino.hostname = url.hostname.replace(/^www\./, "");
      return new Response(null, { status: 301, headers: { Location: destino.toString() } });
    }
  }

  const caminho = url.pathname;

  if (caminho === "/") {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return comCabecalhos(new Response("Método não permitido", { status: 405, headers: { Allow: "GET, HEAD" } }), url, "simples");
    }
    const res = await paginaComCache(env, url, ctx);
    const saida = comCabecalhos(res, url, "publico");
    saida.headers.set("Cache-Control", "no-cache");
    return req.method === "HEAD" ? new Response(null, saida) : saida;
  }

  if (caminho === BASE || caminho.startsWith(BASE + "/")) {
    const aoMudarPagina = async () => {
      await (caches as unknown as { default: Cache }).default.delete(chaveCache(url));
    };
    const res = await rotaAdmin(req, env, caminho, aoMudarPagina);
    return comCabecalhos(res, url, res.status === 404 ? "simples" : "admin");
  }

  if (caminho.startsWith("/estatico/") && (req.method === "GET" || req.method === "HEAD")) {
    const res = await env.ASSETS.fetch(req);
    if (res.status === 404) return comCabecalhos(naoEncontrado(), url, "simples");
    return comCabecalhos(res, url, "arquivo");
  }

  if (caminho === "/robots.txt") {
    return comCabecalhos(
      new Response(`User-agent: *\nDisallow: /admin\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } }),
      url,
      "simples",
    );
  }

  return comCabecalhos(naoEncontrado(), url, "simples");
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      return await atender(req, env, ctx);
    } catch (e) {
      const url = new URL(req.url);
      if (e instanceof RespostaErro) {
        return comCabecalhos(new Response(e.message, { status: e.status, headers: { "Content-Type": "text/plain; charset=utf-8" } }), url, "simples");
      }
      // Erro inesperado: registra para a Cloudflare e mostra uma mensagem genérica, sem detalhes técnicos.
      console.error("erro", e instanceof Error ? e.stack : e);
      return comCabecalhos(
        new Response("Algo deu errado. Tente de novo em instantes.", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } }),
        url,
        "simples",
      );
    }
  },
} satisfies ExportedHandler<Env>;
