// A página pública de links. O conteúdo e as cores vêm do banco; o visual vem de estilo.ts.

import { cssDasCores } from "./cores";
import type { Botao, Config } from "./dados";
import { ESTILO } from "./estilo";
import { fixo, html, type Seguro } from "./html";
import { corValida, linkSeguroParaExibir } from "./validacao";

// A página pública não roda nenhum script e só carrega a própria foto.
export const CSP_PUBLICA = [
  "default-src 'none'",
  "img-src 'self' data:",
  "style-src 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const SETA = fixo(
  '<svg class="seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M13.5 5.5 20 12l-6.5 6.5"/></svg>',
);

function itemBotao(b: Botao): Seguro | "" {
  const href = linkSeguroParaExibir(b.url);
  if (!href) return "";
  const novaAba = href.startsWith("http") ? html` target="_blank" rel="noopener noreferrer"` : "";
  return html`
      <li${b.tipo === "destaque" ? html` class="destaque"` : ""}><a href="${href}"${novaAba}><span class="texto"><span class="titulo">${b.titulo}</span>${b.apoio ? html`<span class="apoio">${b.apoio}</span>` : ""}</span>${SETA}</a></li>`;
}

export function paginaPublica(botoes: Botao[], c: Config, origem: string): string {
  const nome = c.perfil_nome;
  const descricao = c.perfil_descricao ? `${nome}. ${c.perfil_descricao}` : `Links de ${nome}`;
  const foto = /^perfil\.(jpg|png|webp)$/.test(c.foto) ? `/estatico/${c.foto}` : "";
  return html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${nome} | Links</title>
<meta name="description" content="${descricao}">
${corValida(c.cor_fundo) ? html`<meta name="theme-color" content="${c.cor_fundo}">` : ""}
<link rel="canonical" href="${origem}/">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${nome}">
<meta property="og:description" content="${descricao}">
<meta property="og:url" content="${origem}/">
${foto ? html`<meta property="og:image" content="${origem}${foto}">` : ""}
<link rel="icon" href="data:,">
<style>${fixo(cssDasCores(c))}
${fixo(ESTILO)}</style>
</head>
<body>
<main>
  <header class="perfil">
    ${foto ? html`<img src="${foto}" width="120" height="120" alt="Imagem de perfil de ${nome}" fetchpriority="high">` : ""}
    <h1>${nome}</h1>
    ${c.perfil_descricao ? html`<p class="frase">${c.perfil_descricao}</p>` : ""}
  </header>
  <nav aria-label="Links">
    <ul class="links">${botoes.map(itemBotao)}
    </ul>
  </nav>
</main>
</body>
</html>`.valor;
}
