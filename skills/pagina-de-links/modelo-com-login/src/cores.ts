// Escolhe sozinho o texto preto ou branco sobre cada cor, pelo que der mais leitura (contraste da norma WCAG).

import { corValida } from "./validacao";

export interface Cores {
  cor_fundo: string;
  cor_botoes: string;
  cor_destaque: string;
}

const PADRAO: Cores = { cor_fundo: "#ffffff", cor_botoes: "#e6e6e6", cor_destaque: "#1f1f1f" };

function luminancia(hexa: string): number {
  const canal = (i: number): number => {
    const c = parseInt(hexa.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
}

export function contraste(a: string, b: string): number {
  const x = luminancia(a);
  const y = luminancia(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function textoSobre(cor: string): string {
  return contraste(cor, "#000000") >= contraste(cor, "#ffffff") ? "#000000" : "#ffffff";
}

/** Variáveis de cor da página. Valor estranho no banco é trocado pelo padrão: nunca entra texto livre no CSS. */
export function cssDasCores(c: Cores): string {
  const f = corValida(c.cor_fundo) ? c.cor_fundo : PADRAO.cor_fundo;
  const b = corValida(c.cor_botoes) ? c.cor_botoes : PADRAO.cor_botoes;
  const d = corValida(c.cor_destaque) ? c.cor_destaque : PADRAO.cor_destaque;
  const borda = (cor: string): string => (contraste(f, cor) < 1.5 ? textoSobre(f) : cor);
  return (
    `:root{--fundo:${f};--sobre-fundo:${textoSobre(f)};--botao:${b};--sobre-botao:${textoSobre(b)};` +
    `--destaque:${d};--sobre-destaque:${textoSobre(d)};--borda-botao:${borda(b)};--borda-destaque:${borda(d)};}`
  );
}

/** Aviso para quem escolhe as cores no painel. Vazio quando está tudo bem. */
export function avisoDasCores(c: Cores): string {
  const some = [
    contraste(c.cor_fundo, c.cor_botoes) < 1.5 ? "dos botões" : "",
    contraste(c.cor_fundo, c.cor_destaque) < 1.5 ? "do destaque" : "",
  ].filter(Boolean);
  return some.length ? `Atenção: a cor ${some.join(" e a ")} é quase igual à do fundo. A página ganhou um contorno para eles não sumirem.` : "";
}
