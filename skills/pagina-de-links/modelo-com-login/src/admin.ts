// Área administrativa: /admin. Só entra quem tem e-mail e senha; tudo é conferido no servidor.

import {
  adminExiste,
  chaveConfigurada,
  conferirChave,
  conferirLogin,
  conferirSenhaAtual,
  cookieApagado,
  criarSessao,
  csrfValido,
  emailDoAdmin,
  encerrarOutrasSessoes,
  encerrarSessao,
  limparTentativas,
  origemValida,
  registrarTentativa,
  salvarAdmin,
  sessaoAtual,
  trocarSenha,
  type Env,
  type Sessao,
} from "./auth";
import {
  atualizarBotao,
  botao,
  config,
  criarBotao,
  definirAtivo,
  excluirBotao,
  historico,
  mover,
  registrar,
  salvarConfig,
  todosBotoes,
  type Botao,
  type Config,
  type DadosBotao,
} from "./dados";
import { avisoDasCores } from "./cores";
import { html, type Seguro } from "./html";
import * as v from "./validacao";

export const BASE = "/admin";
const LIMITE_CORPO = 16 * 1024;

// Mensagens de confirmação: só códigos desta lista aparecem na tela (nada do endereço é repetido na página).
const AVISOS: Record<string, string> = {
  criado: "Botão criado. Já está na página.",
  salvo: "Alterações salvas.",
  ativado: "Botão ativado. Já aparece na página.",
  desativado: "Botão desativado. Saiu da página, mas continua guardado aqui.",
  excluido: "Botão excluído.",
  ordem: "Ordem alterada.",
  perfil: "Perfil salvo.",
  cores: "Cores salvas. A cor do texto se ajusta sozinha.",
  senha: "Senha trocada. Outros aparelhos conectados foram desconectados.",
  entrou: "Você entrou.",
  acesso: "Acesso criado. Guarde a senha num lugar seguro.",
};

const NOME_TIPO: Record<v.Tipo, string> = { normal: "Normal", destaque: "Destaque" };

export class RespostaErro extends Error {
  constructor(readonly status: number, mensagem: string) {
    super(mensagem);
  }
}

// ---------- Utilidades ----------

function paginaHtml(titulo: string, conteudo: Seguro, status = 200, extras: Record<string, string> = {}): Response {
  const corpo = html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${titulo} | Admin da página de links</title>
<link rel="stylesheet" href="/estatico/admin.css?v=1">
<script src="/estatico/admin.js?v=1" defer></script>
</head>
<body>
${conteudo}
</body>
</html>`;
  return new Response(corpo.valor, { status, headers: { "Content-Type": "text/html; charset=utf-8", ...extras } });
}

function redirecionar(destino: string, extras: Record<string, string> = {}): Response {
  return new Response(null, { status: 303, headers: { Location: destino, ...extras } });
}

async function lerFormulario(req: Request): Promise<FormData> {
  const tipo = (req.headers.get("Content-Type") ?? "").split(";")[0]?.trim().toLowerCase();
  // Só formulário simples. Envio de arquivo (multipart) e JSON são recusados: não existe upload aqui.
  if (tipo !== "application/x-www-form-urlencoded") throw new RespostaErro(415, "Formato de envio não aceito.");
  const declarado = Number(req.headers.get("Content-Length") ?? "0");
  if (declarado > LIMITE_CORPO) throw new RespostaErro(413, "Envio grande demais.");
  const leitor = req.body?.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  if (leitor) {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > LIMITE_CORPO) {
        await leitor.cancel();
        throw new RespostaErro(413, "Envio grande demais.");
      }
      partes.push(value);
    }
  }
  const junto = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    junto.set(p, pos);
    pos += p.byteLength;
  }
  const params = new URLSearchParams(new TextDecoder().decode(junto));
  const fd = new FormData();
  for (const [k, val] of params) fd.append(k, val);
  return fd;
}

function campoCsrf(s: Sessao): Seguro {
  return html`<input type="hidden" name="csrf" value="${s.csrf}">`;
}

function host(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === "mailto:" || u.protocol === "tel:" ? url : u.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function quando(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const d = new Date(t - 3 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}h${p(d.getUTCMinutes())}`;
}

// ---------- Telas sem login ----------

function telaLogin(erro = "", email = "", status = 200): Response {
  return paginaHtml(
    "Entrar",
    html`<main class="porta">
  <h1>Página de links</h1>
  <p class="sub">Área administrativa</p>
  ${erro ? html`<p class="erro" role="alert">${erro}</p>` : ""}
  <form method="post" action="${BASE}/entrar" class="cartao">
    <label>E-mail<input type="email" name="email" autocomplete="username" required maxlength="120" value="${email}"></label>
    <label>Senha<input type="password" name="senha" autocomplete="current-password" required maxlength="128"></label>
    <button type="submit" class="primario">Entrar</button>
  </form>
  <p class="rodape"><a href="${BASE}/chave">Esqueci a senha</a> · <a href="/">Ver a página</a></p>
</main>`,
    status,
  );
}

async function telaChave(env: Env, erro = "", email = "", status = 200): Promise<Response> {
  const existe = await adminExiste(env);
  const titulo = existe ? "Recuperar acesso" : "Primeiro acesso";
  if (!chaveConfigurada(env)) {
    return paginaHtml(
      titulo,
      html`<main class="porta">
  <h1>${titulo}</h1>
  <div class="cartao">
    <p>Para ${existe ? "criar uma senha nova" : "criar o acesso"}, quem administra a conta da Cloudflare precisa cadastrar a chave de acesso.</p>
    <ol>
      <li>Entre em <strong>dash.cloudflare.com</strong> com a conta do site.</li>
      <li>Abra <strong>Workers e Pages</strong>, depois <strong>${env.NOME_PROJETO ?? "o projeto da página"}</strong>, aba <strong>Configurações</strong>.</li>
      <li>Em <strong>Variáveis e segredos</strong>, clique em <strong>Adicionar</strong>, escolha <strong>Segredo</strong>, nome <code>CHAVE_ADMIN</code>, e escreva uma frase longa (20 caracteres ou mais).</li>
      <li>Volte aqui e use essa frase como chave.</li>
    </ol>
  </div>
  <p class="rodape"><a href="${BASE}">Voltar</a></p>
</main>`,
      status,
    );
  }
  return paginaHtml(
    titulo,
    html`<main class="porta">
  <h1>${titulo}</h1>
  <p class="sub">${existe ? "Use a chave de acesso cadastrada na Cloudflare para criar uma senha nova." : "Use a chave de acesso cadastrada na Cloudflare para criar o login."}</p>
  ${erro ? html`<p class="erro" role="alert">${erro}</p>` : ""}
  <form method="post" action="${BASE}/chave" class="cartao">
    <label>Chave de acesso<input type="password" name="chave" autocomplete="off" required maxlength="256"></label>
    <label>E-mail para entrar<input type="email" name="email" autocomplete="username" required maxlength="120" value="${email}"></label>
    <label>Senha nova <small>pelo menos 12 caracteres</small><input type="password" name="senha_nova" autocomplete="new-password" required minlength="12" maxlength="128"></label>
    <label>Repita a senha<input type="password" name="senha_confirmacao" autocomplete="new-password" required minlength="12" maxlength="128"></label>
    <button type="submit" class="primario">Salvar acesso</button>
  </form>
  <p class="rodape">Cada chave funciona uma vez só. <a href="${BASE}">Voltar</a></p>
</main>`,
    status,
  );
}

// ---------- Painel ----------

function seletorTipo(atual: v.Tipo): Seguro {
  const opcoes: { valor: v.Tipo; nome: string; dica: string }[] = [
    { valor: "normal", nome: "Normal", dica: "Um botão da lista" },
    { valor: "destaque", nome: "Destaque", dica: "O cartão grande do topo. Só um por vez: o anterior volta a ser normal" },
  ];
  return html`<fieldset class="tipos">
      <legend>Tipo do botão</legend>
      ${opcoes.map(
        (o) => html`<label class="tipo tipo--${o.valor}">
        <input type="radio" name="tipo" value="${o.valor}" ${atual === o.valor ? html`checked` : ""} required>
        <span class="tipo__amostra" aria-hidden="true"></span>
        <span><strong>${o.nome}</strong><small>${o.dica}</small></span>
      </label>`,
      )}
    </fieldset>`;
}

function formBotao(s: Sessao, b: Partial<Botao> | null, acao: string, textoBotao: string, novo: boolean): Seguro {
  const tipo = (b?.tipo ?? "normal") as v.Tipo;
  return html`<form method="post" action="${acao}" class="cartao form-botao">
    ${campoCsrf(s)}
    ${novo ? "" : html`<input type="hidden" name="acao" value="salvar">`}
    ${seletorTipo(tipo)}
    <label>Título <small>obrigatório, até 80 caracteres</small>
      <input name="titulo" required maxlength="80" value="${b?.titulo ?? ""}"></label>
    <label>Texto de apoio <small>a linha menor embaixo do título, até 160</small>
      <input name="apoio" maxlength="160" value="${b?.apoio ?? ""}"></label>
    <label>Link <small>o endereço completo, começando com https://</small>
      <input name="url" type="url" inputmode="url" required maxlength="2000" placeholder="https://" value="${b?.url ?? ""}"></label>
    ${novo
      ? html`<fieldset class="posicao">
      <legend>Onde colocar</legend>
      <label><input type="radio" name="posicao" value="fim" checked> No fim da lista</label>
      <label><input type="radio" name="posicao" value="topo"> No topo</label>
    </fieldset>`
      : ""}
    <div class="acoes-form">
      <button type="submit" class="primario">${textoBotao}</button>
      ${novo ? "" : html`<a href="${BASE}" class="secundario">Cancelar</a>`}
    </div>
  </form>`;
}

function itemLista(s: Sessao, b: Botao, i: number, lista: Botao[]): Seguro {
  // O destaque fica fixo no topo, então ele não sobe nem desce, e nenhum outro passa por cima dele.
  const fixoNoTopo = b.tipo === "destaque";
  const primeiro = i === 0 || lista[i - 1]?.tipo === "destaque";
  return html`<li class="item ${b.ativo ? "" : "item--off"}">
      <div class="item__info">
        <p class="selos"><span class="selo selo--${b.tipo}">${NOME_TIPO[b.tipo]}</span>${b.ativo ? "" : html`<span class="selo selo--off">Desativado</span>`}</p>
        <p class="item__titulo">${b.titulo}</p>
        ${b.apoio ? html`<p class="item__apoio">${b.apoio}</p>` : ""}
        <p class="item__url">${host(b.url)}</p>
      </div>
      <form method="post" action="${BASE}/botoes/${b.id}" class="item__acoes">
        ${campoCsrf(s)}
        <a href="${BASE}/botoes/${b.id}" class="btn">Editar</a>
        <button name="acao" value="${b.ativo ? "desativar" : "ativar"}" class="btn">${b.ativo ? "Desativar" : "Ativar"}</button>
        <button name="acao" value="subir" class="btn icone" ${fixoNoTopo || primeiro ? html`disabled` : ""} aria-label="Subir ${b.titulo}" title="Subir">↑</button>
        <button name="acao" value="descer" class="btn icone" ${fixoNoTopo || i === lista.length - 1 ? html`disabled` : ""} aria-label="Descer ${b.titulo}" title="Descer">↓</button>
        <button name="acao" value="excluir" class="btn perigo" data-confirmar="Excluir o botão &quot;${b.titulo}&quot;? Não dá para desfazer. Se for só tirar da página, use Desativar.">Excluir</button>
      </form>
    </li>`;
}

async function telaPainel(env: Env, s: Sessao, aviso = "", erro: { secao: string; texto: string } | null = null, rascunho: Partial<Botao> | null = null, rascunhoConfig: Partial<Config> | null = null): Promise<Response> {
  const [botoes, cfgSalva, hist, email] = await Promise.all([todosBotoes(env), config(env), historico(env), emailDoAdmin(env)]);
  const c = { ...cfgSalva, ...(rascunhoConfig ?? {}) };
  const erroEm = (secao: string) => (erro && erro.secao === secao ? html`<p class="erro" role="alert">${erro.texto}</p>` : "");
  return paginaHtml(
    "Painel",
    html`<header class="barra">
  <div><strong>Página de links</strong><span>${email}</span></div>
  <nav>
    <a href="/" target="_blank" rel="noopener" class="btn">Ver página</a>
    <form method="post" action="${BASE}/sair">${campoCsrf(s)}<button class="btn">Sair</button></form>
  </nav>
</header>
<main class="painel">
  ${aviso ? html`<p class="ok" role="status">${aviso}</p>` : ""}

  <section id="botoes">
    <h2>Botões</h2>
    <p class="dica">A página mostra os botões ativos nesta ordem, com o destaque sempre no topo. Desativar tira da página sem apagar.</p>
    ${botoes.length
      ? html`<ol class="lista">${botoes.map((b, i) => itemLista(s, b, i, botoes))}</ol>`
      : html`<p class="vazio">Nenhum botão ainda. Crie o primeiro aqui embaixo.</p>`}
  </section>

  <section id="novo">
    <h2>Novo botão</h2>
    ${erroEm("novo")}
    ${formBotao(s, rascunho, `${BASE}/botoes`, "Criar botão", true)}
  </section>

  <section id="perfil">
    <h2>Perfil</h2>
    ${erroEm("perfil")}
    <form method="post" action="${BASE}/config" class="cartao">
      ${campoCsrf(s)}<input type="hidden" name="secao" value="perfil">
      <label>Nome<input name="perfil_nome" required maxlength="60" value="${c.perfil_nome}"></label>
      <label>Descrição <small>a frase embaixo do nome, até 160</small><input name="perfil_descricao" maxlength="160" value="${c.perfil_descricao}"></label>
      <button type="submit" class="primario">Salvar perfil</button>
    </form>
  </section>

  <section id="cores">
    <h2>Cores</h2>
    <p class="dica">O texto por cima de cada cor vira preto ou branco sozinho, o que der mais leitura.</p>
    ${avisoDasCores(cfgSalva) ? html`<p class="atencao">${avisoDasCores(cfgSalva)}</p>` : ""}
    ${erroEm("cores")}
    <form method="post" action="${BASE}/config" class="cartao cores">
      ${campoCsrf(s)}<input type="hidden" name="secao" value="cores">
      <label>Fundo<input type="color" name="cor_fundo" required value="${c.cor_fundo}"></label>
      <label>Botões<input type="color" name="cor_botoes" required value="${c.cor_botoes}"></label>
      <label>Destaque<input type="color" name="cor_destaque" required value="${c.cor_destaque}"></label>
      <button type="submit" class="primario">Salvar cores</button>
    </form>
  </section>

  <section id="senha">
    <h2>Trocar senha</h2>
    ${erroEm("senha")}
    <form method="post" action="${BASE}/senha" class="cartao">
      ${campoCsrf(s)}
      <input type="email" name="email" value="${email}" autocomplete="username" hidden>
      <label>Senha atual<input type="password" name="senha_atual" autocomplete="current-password" required maxlength="128"></label>
      <label>Senha nova <small>pelo menos 12 caracteres</small><input type="password" name="senha_nova" autocomplete="new-password" required minlength="12" maxlength="128"></label>
      <label>Repita a senha nova<input type="password" name="senha_confirmacao" autocomplete="new-password" required minlength="12" maxlength="128"></label>
      <button type="submit" class="primario">Trocar senha</button>
    </form>
  </section>

  <section id="atividade">
    <h2>Atividade recente</h2>
    <p class="dica">Tudo o que foi feito no admin, inclusive tentativas de login erradas. Se aparecer algo que você não fez, troque a senha.</p>
    ${hist.length
      ? html`<ul class="historico">${hist.map((h) => html`<li><time>${quando(h.momento)}</time> <span>${h.acao}</span>${h.detalhe ? html` <em>${h.detalhe}</em>` : ""}</li>`)}</ul>`
      : html`<p class="vazio">Nada ainda.</p>`}
  </section>
</main>`,
    erro ? 400 : 200,
  );
}

async function telaEditar(env: Env, s: Sessao, b: Partial<Botao> & { id: number }, erro = ""): Promise<Response> {
  return paginaHtml(
    "Editar botão",
    html`<header class="barra">
  <div><strong>Editar botão</strong></div>
  <nav><a href="${BASE}" class="btn">Voltar</a></nav>
</header>
<main class="painel">
  ${erro ? html`<p class="erro" role="alert">${erro}</p>` : ""}
  ${formBotao(s, b, `${BASE}/botoes/${b.id}`, "Salvar alterações", false)}
</main>`,
    erro ? 400 : 200,
  );
}

// ---------- Leitura do formulário do botão ----------

function dadosDoForm(form: FormData): DadosBotao {
  return {
    tipo: v.tipo(form),
    titulo: v.texto(form, "titulo", "Título", 80, true),
    apoio: v.texto(form, "apoio", "Texto de apoio", 160),
    url: v.link(form, "url"),
  };
}

function rascunhoDoForm(form: FormData): Partial<Botao> {
  const s = (k: string) => {
    const x = form.get(k);
    return typeof x === "string" ? x.slice(0, 2000) : "";
  };
  return { tipo: s("tipo") === "destaque" ? "destaque" : "normal", titulo: s("titulo"), apoio: s("apoio"), url: s("url") };
}

// ---------- Rotas ----------

function idDaRota(trecho: string | undefined): number | null {
  // Só número inteiro positivo. "1 OR 1=1", "-1", "../" e afins viram "não encontrado".
  if (!trecho || !/^[1-9]\d{0,8}$/.test(trecho)) return null;
  return Number(trecho);
}

export async function rotaAdmin(req: Request, env: Env, caminho: string, aoMudarPagina: () => Promise<void>): Promise<Response> {
  const metodo = req.method;
  if (metodo !== "GET" && metodo !== "HEAD" && metodo !== "POST") {
    return new Response("Método não permitido", { status: 405, headers: { Allow: "GET, POST" } });
  }
  const partes = caminho.slice(BASE.length).split("/").filter(Boolean);
  const rota = partes[0] ?? "";

  // Todo POST precisa vir do próprio site.
  if (metodo === "POST" && !origemValida(req)) return new Response("Pedido recusado: origem desconhecida.", { status: 403 });

  // --- Rotas abertas (sem login) ---
  if (rota === "entrar" && metodo === "POST") {
    const form = await lerFormulario(req);
    const email = v.texto(form, "email", "E-mail", 120).toLowerCase();
    const senha = v.senhaDigitada(form, "senha");
    const trava = await registrarTentativa(env, req);
    if (!trava.permitido) {
      return telaLogin("Muitas tentativas. Espere 15 minutos e tente de novo.", email, 429);
    }
    if (!(await conferirLogin(env, email, senha))) {
      await registrar(env, "login recusado", email ? `e-mail digitado: ${email.slice(0, 60)}` : "");
      return telaLogin("E-mail ou senha incorretos.", email, 401);
    }
    await limparTentativas(env, trava.chave);
    const { cookie } = await criarSessao(env);
    await registrar(env, "login");
    return redirecionar(`${BASE}?aviso=entrou`, { "Set-Cookie": cookie });
  }

  if (rota === "chave") {
    if (partes.length > 1) return naoEncontrado();
    if (metodo !== "POST") return telaChave(env);
    const form = await lerFormulario(req);
    const email = v.texto(form, "email", "E-mail", 120).toLowerCase();
    if (!chaveConfigurada(env)) return telaChave(env, "", email, 400);
    const trava = await registrarTentativa(env, req);
    if (!trava.permitido) return telaChave(env, "Muitas tentativas. Espere 15 minutos e tente de novo.", email, 429);
    const chave = v.senhaDigitada(form, "chave");
    const resultado = await conferirChave(env, chave);
    if (resultado !== "ok") {
      await registrar(env, "chave recusada", resultado === "usada" ? "chave já usada" : "chave errada");
      return telaChave(
        env,
        resultado === "usada" ? "Esta chave já foi usada. Cadastre uma chave nova na Cloudflare." : "Chave de acesso errada.",
        email,
        401,
      );
    }
    let emailOk: string;
    let senha: string;
    try {
      emailOk = v.email(form);
      senha = v.senhaNova(form, emailOk);
    } catch (e) {
      if (e instanceof v.ErroValidacao) return telaChave(env, e.message, email, 400);
      throw e;
    }
    await salvarAdmin(env, emailOk, senha, chave);
    await encerrarOutrasSessoes(env, null);
    await limparTentativas(env, trava.chave);
    await registrar(env, "acesso criado com a chave", emailOk);
    const { cookie } = await criarSessao(env);
    return redirecionar(`${BASE}?aviso=acesso`, { "Set-Cookie": cookie });
  }

  // --- Daqui para baixo, só com login ---
  const s = await sessaoAtual(env, req);
  if (!s) {
    if (metodo === "POST") return new Response("Sessão expirada. Entre de novo.", { status: 401, headers: { "Set-Cookie": cookieApagado() } });
    if (rota === "" && partes.length === 0) {
      if (!(await adminExiste(env))) return redirecionar(`${BASE}/chave`);
      return telaLogin();
    }
    if (["botoes", "sair", "config", "senha"].includes(rota)) return redirecionar(BASE);
    return naoEncontrado();
  }

  let form: FormData | null = null;
  if (metodo === "POST") {
    form = await lerFormulario(req);
    if (!csrfValido(form, s)) return new Response("Pedido recusado: formulário vencido. Recarregue a página.", { status: 403 });
  }

  try {
    if (rota === "" && partes.length === 0 && metodo !== "POST") {
      const codigo = new URL(req.url).searchParams.get("aviso") ?? "";
      return telaPainel(env, s, AVISOS[codigo] ?? "");
    }

    if (rota === "sair" && form) {
      await encerrarSessao(env, s);
      await registrar(env, "saiu");
      return redirecionar(BASE, { "Set-Cookie": cookieApagado() });
    }

    if (rota === "botoes" && partes.length === 1 && form) {
      let dados: DadosBotao;
      try {
        dados = dadosDoForm(form);
      } catch (e) {
        if (e instanceof v.ErroValidacao) return telaPainel(env, s, "", { secao: "novo", texto: e.message }, rascunhoDoForm(form));
        throw e;
      }
      await criarBotao(env, dados, form.get("posicao") === "topo");
      await registrar(env, "botão criado", dados.titulo);
      await aoMudarPagina();
      return redirecionar(`${BASE}?aviso=criado#botoes`);
    }

    if (rota === "botoes" && partes.length === 2) {
      const id = idDaRota(partes[1]);
      const b = id ? await botao(env, id) : null;
      if (!id || !b) return naoEncontrado();
      if (!form) return telaEditar(env, s, b);

      const acao = form.get("acao");
      switch (acao) {
        case "salvar": {
          let dados: DadosBotao;
          try {
            dados = dadosDoForm(form);
          } catch (e) {
            if (e instanceof v.ErroValidacao) return telaEditar(env, s, { ...rascunhoDoForm(form), id }, e.message);
            throw e;
          }
          await atualizarBotao(env, id, dados);
          await registrar(env, "botão editado", dados.titulo);
          await aoMudarPagina();
          return redirecionar(`${BASE}?aviso=salvo#botoes`);
        }
        case "ativar":
        case "desativar":
          await definirAtivo(env, id, acao === "ativar");
          await registrar(env, acao === "ativar" ? "botão ativado" : "botão desativado", b.titulo);
          await aoMudarPagina();
          return redirecionar(`${BASE}?aviso=${acao === "ativar" ? "ativado" : "desativado"}#botoes`);
        case "subir":
        case "descer":
          await mover(env, id, acao);
          await registrar(env, "ordem alterada", b.titulo);
          await aoMudarPagina();
          return redirecionar(`${BASE}?aviso=ordem#botoes`);
        case "excluir":
          await excluirBotao(env, id);
          await registrar(env, "botão excluído", `${b.titulo} (${host(b.url)})`);
          await aoMudarPagina();
          return redirecionar(`${BASE}?aviso=excluido#botoes`);
        default:
          return new Response("Ação desconhecida.", { status: 400 });
      }
    }

    if (rota === "config" && partes.length === 1 && form) {
      const secao = form.get("secao");
      try {
        if (secao === "perfil") {
          await salvarConfig(env, {
            perfil_nome: v.texto(form, "perfil_nome", "Nome", 60, true),
            perfil_descricao: v.texto(form, "perfil_descricao", "Descrição", 160),
          });
          await registrar(env, "perfil alterado");
          await aoMudarPagina();
          return redirecionar(`${BASE}?aviso=perfil#perfil`);
        }
        if (secao === "cores") {
          await salvarConfig(env, {
            cor_fundo: v.cor(form, "cor_fundo", "Fundo"),
            cor_botoes: v.cor(form, "cor_botoes", "Botões"),
            cor_destaque: v.cor(form, "cor_destaque", "Destaque"),
          });
          await registrar(env, "cores alteradas");
          await aoMudarPagina();
          return redirecionar(`${BASE}?aviso=cores#cores`);
        }
      } catch (e) {
        if (e instanceof v.ErroValidacao && (secao === "perfil" || secao === "cores")) {
          const rascunho: Partial<Config> = {};
          for (const [k, val] of form) if (typeof val === "string" && k !== "csrf" && k !== "secao") (rascunho as Record<string, string>)[k] = val.slice(0, 400);
          return telaPainel(env, s, "", { secao, texto: e.message }, null, rascunho);
        }
        throw e;
      }
      return new Response("Seção desconhecida.", { status: 400 });
    }

    if (rota === "senha" && partes.length === 1 && form) {
      const trava = await registrarTentativa(env, req);
      if (!trava.permitido) return telaPainel(env, s, "", { secao: "senha", texto: "Muitas tentativas. Espere 15 minutos." });
      if (!(await conferirSenhaAtual(env, v.senhaDigitada(form, "senha_atual")))) {
        await registrar(env, "troca de senha recusada", "senha atual errada");
        return telaPainel(env, s, "", { secao: "senha", texto: "A senha atual está errada." });
      }
      let nova: string;
      try {
        nova = v.senhaNova(form, await emailDoAdmin(env));
      } catch (e) {
        if (e instanceof v.ErroValidacao) return telaPainel(env, s, "", { secao: "senha", texto: e.message });
        throw e;
      }
      await trocarSenha(env, nova);
      await encerrarOutrasSessoes(env, s.tokenHash);
      await limparTentativas(env, trava.chave);
      await registrar(env, "senha trocada");
      return redirecionar(`${BASE}?aviso=senha`);
    }
  } catch (e) {
    if (e instanceof v.ErroValidacao) return new Response(e.message, { status: 400 });
    throw e;
  }

  return naoEncontrado();
}

export function naoEncontrado(): Response {
  return new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Página não encontrada</title></head><body style="font-family:system-ui,sans-serif;background:#1f2a30;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center"><main><h1 style="margin:0 0 .5rem">Página não encontrada</h1><p><a href="/" style="color:#fff">Ir para os links</a></p></main></body></html>`,
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}
