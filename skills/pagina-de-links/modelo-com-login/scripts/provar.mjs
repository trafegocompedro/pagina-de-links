// Ensaio no próprio computador: sobe o site e o painel em http://localhost:8787, sem conta e sem publicar nada.
// A chave de primeiro acesso é sorteada a cada vez e só vale aqui. O banco do ensaio é apagado a cada vez.

import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const WRANGLER = join(RAIZ, "node_modules", "wrangler", "bin", "wrangler.js");
const PORTA = process.env.PORTA ?? "8787";
const pasta = mkdtempSync(join(tmpdir(), "pagina-de-links-ensaio-"));
const chave = "ensaio-" + randomBytes(12).toString("hex");
const limpar = () => rmSync(pasta, { recursive: true, force: true });
writeFileSync(join(pasta, "vazio.env"), "");

const banco = spawnSync(process.execPath, [WRANGLER, "d1", "migrations", "apply", "DB", "--local", "--persist-to", pasta], { cwd: RAIZ, encoding: "utf8", env: { ...process.env, CI: "true" } });
if (banco.status !== 0) {
  console.error("Não consegui criar o banco do ensaio. Rode npm install antes.\n" + (banco.stdout ?? "") + (banco.stderr ?? ""));
  limpar();
  process.exit(1);
}

console.log(`
Página:  http://localhost:${PORTA}/
Painel:  http://localhost:${PORTA}/admin
Chave de primeiro acesso, só para este ensaio: ${chave}

No ensaio, use e-mail e senha inventados. Para encerrar, aperte Ctrl + C.
`);

const servidor = spawn(
  process.execPath,
  [WRANGLER, "dev", "--ip", "127.0.0.1", "--port", PORTA, "--persist-to", pasta, "--var", `CHAVE_ADMIN:${chave}`, "--infer-origin-from-routes=false", "--show-interactive-dev-session=false", "--env-file", join(pasta, "vazio.env")],
  { cwd: RAIZ, stdio: "inherit", env: { ...process.env, CI: "true" } },
);
for (const sinal of ["SIGINT", "SIGTERM"]) process.on(sinal, () => servidor.kill("SIGTERM"));
servidor.on("exit", (codigo) => {
  limpar();
  process.exit(codigo ?? 0);
});
