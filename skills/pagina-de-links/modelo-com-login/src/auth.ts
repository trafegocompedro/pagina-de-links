// Login, sessão e trava contra tentativas. Uma única pessoa administra a página.

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Chave de primeiro acesso e de recuperação. Fica só no painel da Cloudflare (segredo), nunca em arquivo. */
  CHAVE_ADMIN?: string;
  /** Nome do projeto na Cloudflare, só para a tela de ajuda dizer onde clicar. */
  NOME_PROJETO?: string;
}

export interface Sessao {
  tokenHash: string;
  csrf: string;
}

const ITERACOES = 100_000; // máximo que a Cloudflare permite para PBKDF2
const SESSAO_MAX = 12 * 60 * 60; // 12 horas no total
const SESSAO_OCIOSA = 2 * 60 * 60; // 2 horas sem uso
const JANELA_IP = 15 * 60;
const LIMITE_IP = 5; // 5 tentativas erradas por IP a cada 15 minutos
const JANELA_GERAL = 60 * 60;
const LIMITE_GERAL = 50; // 50 tentativas erradas no total por hora (ataque espalhado em muitos IPs)
export const COOKIE = "__Host-sessao";

const agora = (): number => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();

export function hex(bytes: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function deHex(s: string): Uint8Array {
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function aleatorio(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256(texto: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(texto)));
}

export async function sha256Base64(texto: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(texto)));
  let s = "";
  for (const b of d) s += String.fromCharCode(b);
  return btoa(s);
}

/** Comparação em tempo constante: o tempo de resposta não revela quantos caracteres batem. */
export function iguais(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

async function derivar(senha: string, sal: Uint8Array, iteracoes: number): Promise<string> {
  const chave = await crypto.subtle.importKey("raw", enc.encode(senha.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes }, chave, 256);
  return hex(bits);
}

export async function gerarHashSenha(senha: string): Promise<{ hash: string; sal: string; iteracoes: number }> {
  const sal = aleatorio(16);
  return { hash: await derivar(senha, sal, ITERACOES), sal: hex(sal), iteracoes: ITERACOES };
}

// Usado quando o e-mail não existe: faz o mesmo trabalho para o tempo de resposta não entregar se o e-mail existe.
let SAL_FALSO: string | null = null;

export async function conferirLogin(env: Env, email: string, senha: string): Promise<boolean> {
  const adm = await env.DB.prepare("SELECT email, senha_hash, senha_sal, iteracoes FROM admin WHERE id = 1").first<{
    email: string;
    senha_hash: string;
    senha_sal: string;
    iteracoes: number;
  }>();
  if (!adm) {
    SAL_FALSO ??= hex(aleatorio(16));
    await derivar(senha, deHex(SAL_FALSO), ITERACOES);
    return false;
  }
  const calculado = await derivar(senha, deHex(adm.senha_sal), adm.iteracoes);
  const senhaOk = iguais(calculado, adm.senha_hash);
  const emailOk = iguais(email, adm.email);
  return senhaOk && emailOk;
}

export async function conferirSenhaAtual(env: Env, senha: string): Promise<boolean> {
  const adm = await env.DB.prepare("SELECT senha_hash, senha_sal, iteracoes FROM admin WHERE id = 1").first<{
    senha_hash: string;
    senha_sal: string;
    iteracoes: number;
  }>();
  if (!adm) return false;
  return iguais(await derivar(senha, deHex(adm.senha_sal), adm.iteracoes), adm.senha_hash);
}

export async function adminExiste(env: Env): Promise<boolean> {
  return (await env.DB.prepare("SELECT 1 AS x FROM admin WHERE id = 1").first()) !== null;
}

export async function emailDoAdmin(env: Env): Promise<string> {
  const r = await env.DB.prepare("SELECT email FROM admin WHERE id = 1").first<{ email: string }>();
  return r?.email ?? "";
}

// ---------- Sessão ----------

export async function criarSessao(env: Env): Promise<{ cookie: string }> {
  const token = base64url(aleatorio(32));
  const csrf = base64url(aleatorio(24));
  const t = agora();
  await env.DB.prepare("INSERT INTO sessoes (token_hash, csrf, criada_em, expira_em, ultimo_uso) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256(token), csrf, t, t + SESSAO_MAX, t)
    .run();
  return { cookie: `${COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${SESSAO_MAX}` };
}

export function cookieApagado(): string {
  return `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`;
}

function lerCookie(req: Request): string | null {
  const bruto = req.headers.get("Cookie") ?? "";
  for (const parte of bruto.split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === COOKIE) {
      const token = v.join("=");
      return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
    }
  }
  return null;
}

export async function sessaoAtual(env: Env, req: Request): Promise<Sessao | null> {
  const token = lerCookie(req);
  if (!token) return null;
  const tokenHash = await sha256(token);
  const t = agora();
  const s = await env.DB.prepare(
    "SELECT csrf, ultimo_uso FROM sessoes WHERE token_hash = ? AND expira_em > ? AND ultimo_uso > ?",
  )
    .bind(tokenHash, t, t - SESSAO_OCIOSA)
    .first<{ csrf: string; ultimo_uso: number }>();
  if (!s) return null;
  if (t - s.ultimo_uso > 60) {
    await env.DB.prepare("UPDATE sessoes SET ultimo_uso = ? WHERE token_hash = ?").bind(t, tokenHash).run();
  }
  return { tokenHash, csrf: s.csrf };
}

export async function encerrarSessao(env: Env, s: Sessao): Promise<void> {
  await env.DB.prepare("DELETE FROM sessoes WHERE token_hash = ?").bind(s.tokenHash).run();
}

export async function encerrarOutrasSessoes(env: Env, manter: string | null): Promise<void> {
  if (manter) await env.DB.prepare("DELETE FROM sessoes WHERE token_hash <> ?").bind(manter).run();
  else await env.DB.prepare("DELETE FROM sessoes").run();
}

// ---------- Trava contra tentativas ----------

async function chaveIp(env: Env, req: Request): Promise<string> {
  // CF-Connecting-IP é preenchido pela própria Cloudflare; o visitante não consegue falsificar.
  const ip = req.headers.get("CF-Connecting-IP") ?? "local";
  const sal = await env.DB.prepare("SELECT valor FROM config WHERE chave = 'sal_ip'").first<{ valor: string }>();
  return "ip:" + (await sha256((sal?.valor ?? "") + ip)).slice(0, 32);
}

/**
 * Registra a tentativa ANTES de conferir a senha e devolve se ainda está dentro do limite.
 * Registrar antes impede que muitos pedidos ao mesmo tempo passem pela trava.
 */
export async function registrarTentativa(env: Env, req: Request): Promise<{ permitido: boolean; chave: string }> {
  const chave = await chaveIp(env, req);
  const t = agora();
  const contar = () =>
    env.DB.batch<{ n: number }>([
      env.DB.prepare("SELECT COUNT(*) AS n FROM tentativas WHERE chave = ? AND momento > ?").bind(chave, t - JANELA_IP),
      env.DB.prepare("SELECT COUNT(*) AS n FROM tentativas WHERE chave = 'geral' AND momento > ?").bind(t - JANELA_GERAL),
    ]);
  const dentro = (r: D1Result<{ n: number }>[], folga: number) =>
    (r[0]?.results?.[0]?.n ?? 0) < LIMITE_IP + folga && (r[1]?.results?.[0]?.n ?? 0) < LIMITE_GERAL + folga;

  // Já travado: recusa sem gravar nada (quem insiste não consegue encher o banco).
  if (!dentro(await contar(), 0)) return { permitido: false, chave };
  await env.DB.batch([
    env.DB.prepare("INSERT INTO tentativas (chave, momento) VALUES (?, ?)").bind(chave, t),
    env.DB.prepare("INSERT INTO tentativas (chave, momento) VALUES ('geral', ?)").bind(t),
  ]);
  // Confere de novo depois de gravar: muitos pedidos ao mesmo tempo não furam o limite.
  return { permitido: dentro(await contar(), 1), chave };
}

/** Login certo: as tentativas deste IP somem (a geral fica, só expira com o tempo). */
export async function limparTentativas(env: Env, chave: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM tentativas WHERE chave = ?").bind(chave),
    env.DB.prepare("DELETE FROM tentativas WHERE momento < ?").bind(agora() - 86400),
    env.DB.prepare("DELETE FROM sessoes WHERE expira_em < ?").bind(agora()),
  ]);
}

// ---------- Pedido legítimo? ----------

/**
 * Pedido falso (CSRF): outro site tentando fazer o navegador de quem administra clicar em "salvar" sem a pessoa saber.
 * Três travas: o cookie só vai em pedidos do próprio site (SameSite=Strict), a origem tem que ser
 * o próprio site e cada formulário leva um código secreto da sessão.
 */
export function origemValida(req: Request): boolean {
  const esperado = new URL(req.url).origin;
  const origem = req.headers.get("Origin");
  if (origem) return origem === esperado;
  const referer = req.headers.get("Referer");
  if (referer) {
    try {
      return new URL(referer).origin === esperado;
    } catch {
      return false;
    }
  }
  return false;
}

export function csrfValido(form: FormData, s: Sessao): boolean {
  const v = form.get("csrf");
  return typeof v === "string" && iguais(v, s.csrf);
}

// ---------- Chave de primeiro acesso / recuperação ----------

export function chaveConfigurada(env: Env): boolean {
  return typeof env.CHAVE_ADMIN === "string" && env.CHAVE_ADMIN.length >= 20;
}

export async function conferirChave(env: Env, chaveDigitada: string): Promise<"ok" | "errada" | "usada"> {
  if (!chaveConfigurada(env)) return "errada";
  const certa = await sha256(env.CHAVE_ADMIN as string);
  const digitada = await sha256(chaveDigitada.trim());
  if (!iguais(certa, digitada)) return "errada";
  const usada = await env.DB.prepare("SELECT 1 AS x FROM chaves_usadas WHERE hash = ?").bind(certa).first();
  return usada ? "usada" : "ok";
}

export async function salvarAdmin(env: Env, email: string, senha: string, chaveUsada: string | null): Promise<void> {
  const h = await gerarHashSenha(senha);
  const quando = new Date().toISOString();
  const stmts = [
    env.DB.prepare(
      `INSERT INTO admin (id, email, senha_hash, senha_sal, iteracoes, atualizado_em) VALUES (1, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET email = excluded.email, senha_hash = excluded.senha_hash,
       senha_sal = excluded.senha_sal, iteracoes = excluded.iteracoes, atualizado_em = excluded.atualizado_em`,
    ).bind(email, h.hash, h.sal, h.iteracoes, quando),
  ];
  if (chaveUsada) {
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO chaves_usadas (hash, usada_em) VALUES (?, ?)").bind(await sha256(chaveUsada.trim()), agora()));
  }
  await env.DB.batch(stmts);
}

export async function trocarSenha(env: Env, senha: string): Promise<void> {
  const h = await gerarHashSenha(senha);
  await env.DB.prepare("UPDATE admin SET senha_hash = ?, senha_sal = ?, iteracoes = ?, atualizado_em = ? WHERE id = 1")
    .bind(h.hash, h.sal, h.iteracoes, new Date().toISOString())
    .run();
}
