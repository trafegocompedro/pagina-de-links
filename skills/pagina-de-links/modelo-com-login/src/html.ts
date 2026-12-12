// Montagem de HTML segura por padrão: todo valor que entra no molde `html` é escapado,
// a não ser que já seja um trecho seguro (outro `html`). Assim um título com <script>
// aparece como texto e nunca roda no navegador.

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
};

export function esc(valor: unknown): string {
  return String(valor ?? "").replace(/[&<>"'`]/g, (c) => ESCAPES[c] ?? c);
}

export class Seguro {
  constructor(readonly valor: string) {}
  toString(): string {
    return this.valor;
  }
}

function renderizar(v: unknown): string {
  if (v instanceof Seguro) return v.valor;
  if (Array.isArray(v)) return v.map(renderizar).join("");
  if (v === null || v === undefined || v === false) return "";
  return esc(v);
}

export function html(partes: TemplateStringsArray, ...valores: unknown[]): Seguro {
  let saida = partes[0] ?? "";
  for (let i = 0; i < valores.length; i++) saida += renderizar(valores[i]) + (partes[i + 1] ?? "");
  return new Seguro(saida);
}

/** Só para textos fixos escritos no próprio código (o CSS da página). Nunca para dado do banco. */
export function fixo(texto: string): Seguro {
  return new Seguro(texto);
}
