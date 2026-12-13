// Sobe o site do jeito que a Cloudflare roda (Worker + arquivos + banco D1),
// mas tudo local: banco SQLite novo a cada execução, modo protótipo ligado
// (preços fictícios e pagamento simulado) e nenhum e-mail sai de verdade.
// Uso: node servidor.mjs  (porta 4173, ou PORTA=xxxx)
//   - padrão: painel sem login e gravando (para testar o painel de verdade);
//   - VITRINE=1: como a demonstração pública no ar (painel só com exemplos).
import { spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const PORTA = process.env.PORTA || "4173";
const VITRINE = process.env.VITRINE === "1";
const ESTADO = fileURLToPath(new URL(`./.estado-${PORTA}`, import.meta.url));
const WRANGLER = fileURLToPath(new URL("./node_modules/.bin/wrangler", import.meta.url));

rmSync(ESTADO, { recursive: true, force: true });
const m = spawnSync(WRANGLER, ["d1", "migrations", "apply", "loja-leve", "--local", "--persist-to", ESTADO], {
  cwd: RAIZ, stdio: "inherit", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
});
if (m.status !== 0) process.exit(m.status ?? 1);

const variaveis = VITRINE
  ? ["--var", "LOJA_MODO_DEMO:1", "--var", "PAINEL_VITRINE:1", "--var", "ADMIN_SEM_LOGIN:0"]
  : ["--var", "LOJA_MODO_DEMO:1", "--var", "PAINEL_VITRINE:0", "--var", "ADMIN_SEM_LOGIN:1"];
const dev = spawn(WRANGLER, ["dev", "--port", PORTA, "--ip", "127.0.0.1", "--persist-to", ESTADO, ...variaveis, "--show-interactive-dev-session=false"], {
  cwd: RAIZ, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
});
dev.stdout.on("data", (d) => {
  const t = String(d);
  process.stdout.write(t);
  if (t.includes("Ready on")) console.log(`servidor de testes rodando em http://localhost:${PORTA}`);
});
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { dev.kill(s); process.exit(0); });
dev.on("exit", (c) => process.exit(c ?? 0));
