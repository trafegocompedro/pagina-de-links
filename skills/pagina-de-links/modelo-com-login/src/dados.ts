// Leitura e escrita no banco. Toda consulta usa parâmetros (?), nunca texto colado na consulta:
// é isso que impede "SQL injection" (alguém escrever um comando de banco num campo do formulário).

import type { Env } from "./auth";
import type { Tipo } from "./validacao";

export interface Botao {
  id: number;
  tipo: Tipo;
  titulo: string;
  apoio: string;
  url: string;
  ativo: number;
  ordem: number;
}

export type DadosBotao = Omit<Botao, "id" | "ativo" | "ordem">;

const CAMPOS = "id, tipo, titulo, apoio, url, ativo, ordem";

// O botão de destaque abre sempre a página. Os outros seguem a ordem escolhida no painel.
const ORDEM = "CASE tipo WHEN 'destaque' THEN 0 ELSE 1 END, ordem, id";

// Só um botão pode ser o destaque: quando outro vira destaque, o anterior volta a ser normal.
const soUmDestaque = (env: Env, b: DadosBotao): D1PreparedStatement[] =>
  b.tipo === "destaque" ? [env.DB.prepare("UPDATE botoes SET tipo = 'normal' WHERE tipo = 'destaque'")] : [];

export async function botoesAtivos(env: Env): Promise<Botao[]> {
  const r = await env.DB.prepare(`SELECT ${CAMPOS} FROM botoes WHERE ativo = 1 ORDER BY ${ORDEM}`).all<Botao>();
  return r.results;
}

export async function todosBotoes(env: Env): Promise<Botao[]> {
  const r = await env.DB.prepare(`SELECT ${CAMPOS} FROM botoes ORDER BY ${ORDEM}`).all<Botao>();
  return r.results;
}

export async function botao(env: Env, id: number): Promise<Botao | null> {
  return env.DB.prepare(`SELECT ${CAMPOS} FROM botoes WHERE id = ?`).bind(id).first<Botao>();
}

export async function criarBotao(env: Env, b: DadosBotao, noTopo: boolean): Promise<void> {
  const extremo = await env.DB.prepare(
    noTopo ? "SELECT COALESCE(MIN(ordem), 0) - 10 AS o FROM botoes" : "SELECT COALESCE(MAX(ordem), 0) + 10 AS o FROM botoes",
  ).first<{ o: number }>();
  await env.DB.batch([
    ...soUmDestaque(env, b),
    env.DB.prepare("INSERT INTO botoes (tipo, titulo, apoio, url, ativo, ordem) VALUES (?, ?, ?, ?, 1, ?)").bind(
      b.tipo, b.titulo, b.apoio, b.url, extremo?.o ?? 0,
    ),
  ]);
}

export async function atualizarBotao(env: Env, id: number, b: DadosBotao): Promise<void> {
  await env.DB.batch([
    ...soUmDestaque(env, b),
    env.DB.prepare(
      "UPDATE botoes SET tipo = ?, titulo = ?, apoio = ?, url = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?",
    ).bind(b.tipo, b.titulo, b.apoio, b.url, id),
  ]);
}

export async function definirAtivo(env: Env, id: number, ativo: boolean): Promise<boolean> {
  const r = await env.DB.prepare(
    "UPDATE botoes SET ativo = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?",
  )
    .bind(ativo ? 1 : 0, id)
    .run();
  return (r.meta.changes ?? 0) > 0;
}

export async function excluirBotao(env: Env, id: number): Promise<boolean> {
  const r = await env.DB.prepare("DELETE FROM botoes WHERE id = ?").bind(id).run();
  return (r.meta.changes ?? 0) > 0;
}

/** Sobe ou desce um botão uma posição, trocando a ordem com o vizinho. */
export async function mover(env: Env, id: number, direcao: "subir" | "descer"): Promise<boolean> {
  const lista = await todosBotoes(env);
  const i = lista.findIndex((b) => b.id === id);
  if (i < 0) return false;
  const j = direcao === "subir" ? i - 1 : i + 1;
  const vizinho = lista[j];
  const atual = lista[i];
  if (!vizinho || !atual) return true;
  // Renumera tudo de 10 em 10 com a troca feita: a ordem fica sempre limpa, mesmo com empates.
  [lista[i], lista[j]] = [vizinho, atual];
  await env.DB.batch(lista.map((b, k) => env.DB.prepare("UPDATE botoes SET ordem = ? WHERE id = ?").bind((k + 1) * 10, b.id)));
  return true;
}

export type Config = Record<"perfil_nome" | "perfil_descricao" | "foto" | "cor_fundo" | "cor_botoes" | "cor_destaque", string>;

const PADRAO: Config = { perfil_nome: "Minha página", perfil_descricao: "", foto: "", cor_fundo: "", cor_botoes: "", cor_destaque: "" };

export async function config(env: Env): Promise<Config> {
  const r = await env.DB.prepare("SELECT chave, valor FROM config WHERE chave <> 'sal_ip'").all<{ chave: string; valor: string }>();
  const c: Config = { ...PADRAO };
  for (const { chave, valor } of r.results) if (chave in c) c[chave as keyof Config] = valor;
  return c;
}

export async function salvarConfig(env: Env, valores: Partial<Config>): Promise<void> {
  const stmts = Object.entries(valores).map(([chave, valor]) =>
    env.DB.prepare("INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").bind(
      chave,
      valor ?? "",
    ),
  );
  if (stmts.length) await env.DB.batch(stmts);
}

export async function registrar(env: Env, acao: string, detalhe = ""): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("INSERT INTO historico (acao, detalhe) VALUES (?, ?)").bind(acao.slice(0, 40), detalhe.slice(0, 200)),
    // Guarda só os 300 registros mais recentes.
    env.DB.prepare("DELETE FROM historico WHERE id <= (SELECT id FROM historico ORDER BY id DESC LIMIT 1 OFFSET 300)"),
  ]);
}

export async function historico(env: Env, limite = 15): Promise<{ momento: string; acao: string; detalhe: string }[]> {
  const r = await env.DB.prepare("SELECT momento, acao, detalhe FROM historico ORDER BY id DESC LIMIT ?")
    .bind(limite)
    .all<{ momento: string; acao: string; detalhe: string }>();
  return r.results;
}
