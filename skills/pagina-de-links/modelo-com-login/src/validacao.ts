// Tudo que chega do formulário passa por aqui antes de ir para o banco.
// Nada é confiado só porque veio da tela do admin: alguém pode mandar o pedido por fora dela.

export class ErroValidacao extends Error {}

export const TIPOS = ["normal", "destaque"] as const;
export type Tipo = (typeof TIPOS)[number];

// Caracteres invisíveis e de controle (inclui os que invertem a direção do texto, usados para disfarçar links).
const INVISIVEIS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁠-⁯﻿]/g;

function bruto(form: FormData, campo: string): string {
  const v = form.get(campo);
  if (v === null) return "";
  if (typeof v !== "string") throw new ErroValidacao("Este formulário não aceita arquivos.");
  return v;
}

export function texto(form: FormData, campo: string, nome: string, max: number, obrigatorio = false): string {
  const v = bruto(form, campo).replace(INVISIVEIS, "").replace(/[\r\n\t]+/g, " ").trim();
  if (obrigatorio && !v) throw new ErroValidacao(`Preencha o campo "${nome}".`);
  if ([...v].length > max) throw new ErroValidacao(`O campo "${nome}" aceita até ${max} caracteres.`);
  return v;
}

/** Endereço do botão: só https, http, e-mail (mailto) ou telefone (tel). Nada de javascript: ou data:. */
export function link(form: FormData, campo: string): string {
  const v = texto(form, campo, "Link", 2000, true);
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    throw new ErroValidacao('Link inválido. Copie o endereço completo, começando com "https://".');
  }
  if (!["https:", "http:", "mailto:", "tel:"].includes(u.protocol)) {
    throw new ErroValidacao('O link precisa começar com "https://" (ou ser mailto: ou tel:).');
  }
  if (u.protocol === "https:" || u.protocol === "http:") {
    if (!u.hostname.includes(".") || u.hostname.endsWith(".")) throw new ErroValidacao("Link inválido: falta o domínio do site.");
    // https://banco.com@golpe.com engana o olho: o destino real é golpe.com.
    if (u.username || u.password) throw new ErroValidacao("Link com usuário ou senha embutidos não é aceito.");
  }
  const final = u.toString();
  if (final.length > 2000) throw new ErroValidacao("Link longo demais.");
  return final;
}

/** Confere de novo na hora de mostrar a página (segunda trava, caso o banco tenha algo estranho). */
export function linkSeguroParaExibir(url: string): string | null {
  try {
    const u = new URL(url);
    return ["https:", "http:", "mailto:", "tel:"].includes(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}

export function tipo(form: FormData): Tipo {
  const v = bruto(form, "tipo");
  if (!(TIPOS as readonly string[]).includes(v)) throw new ErroValidacao("Escolha o tipo do botão.");
  return v as Tipo;
}

/** Cor: só o formato #rrggbb. É o que impede alguém de colar código no lugar da cor. */
export function corValida(v: string): boolean {
  return /^#[0-9a-f]{6}$/.test(v);
}

export function cor(form: FormData, campo: string, nome: string): string {
  const v = texto(form, campo, nome, 20, true).toLowerCase();
  if (!corValida(v)) throw new ErroValidacao(`A cor de "${nome}" precisa ser um código como #143329.`);
  return v;
}

export function email(form: FormData): string {
  const v = texto(form, "email", "E-mail", 120, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new ErroValidacao("E-mail inválido.");
  return v;
}

export function senhaNova(form: FormData, emailDaConta: string): string {
  const s = bruto(form, "senha_nova");
  const c = bruto(form, "senha_confirmacao");
  if ([...s].length < 12) throw new ErroValidacao("A senha precisa ter pelo menos 12 caracteres. Uma frase curta funciona bem.");
  if ([...s].length > 128) throw new ErroValidacao("A senha aceita até 128 caracteres.");
  if (s !== c) throw new ErroValidacao("A confirmação não bate com a senha.");
  const usuario = emailDaConta.split("@")[0] ?? "";
  if (usuario.length >= 4 && s.toLowerCase().includes(usuario)) throw new ErroValidacao("A senha não pode conter o e-mail.");
  if (/^(.)\1+$/.test(s)) throw new ErroValidacao("Escolha uma senha menos previsível.");
  return s;
}

export function senhaDigitada(form: FormData, campo: string): string {
  const s = bruto(form, campo);
  return s.length > 256 ? s.slice(0, 256) : s;
}
