// Teste de estresse do banco de pedidos: dispara muitos pedidos ao mesmo tempo.
// Uso: node ferramentas/estresse.mjs [url] [pedidos] [simultâneos]
// Ex.:  node ferramentas/estresse.mjs https://loja-leve.<sua-conta>.workers.dev 500 50
// ATENÇÃO: só rode contra a prévia (banco de teste). No site no ar a API recusa sem preços.
const [url = "http://localhost:8787", N = "300", CONC = "30"] = process.argv.slice(2);
const total = Number(N), simultaneos = Number(CONC);

const lista = await (await fetch(`${url}/api/loja/produtos`)).json();
const produtos = (lista.produtos || lista).filter((p) => p.tipo === "venda" && p.preco && !p.variacoes && !p.escolhas);
if (!produtos.length) throw new Error("Nenhum produto com preço: rode contra a prévia (modo protótipo).");

let proximo = 0;
const resultados = [];
const inicio = performance.now();

async function trabalhador() {
  while (proximo < total) {
    const k = proximo++;
    const t = performance.now();
    try {
      const r = await fetch(`${url}/api/loja/pedido`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: `Estresse ${k}`, email: `estresse${k}@exemplo.com`, telefone: "11999999999",
          cep: "06700000", endereco: `Rua Teste, ${k} - Cotia`, observacao: "teste de estresse",
          itens: [{ s: produtos[k % produtos.length].slug, q: 1 + (k % 3) }],
        }),
      });
      const j = await r.json().catch(() => ({}));
      resultados.push({ status: r.status, ms: performance.now() - t, numero: j.numero, erro: j.erro });
    } catch (e) {
      resultados.push({ status: 0, ms: performance.now() - t, erro: String(e) });
    }
  }
}

await Promise.all(Array.from({ length: simultaneos }, trabalhador));
const segundos = (performance.now() - inicio) / 1000;
const ok = resultados.filter((r) => r.status === 200);
const tempos = ok.map((r) => r.ms).sort((a, b) => a - b);
const pct = (p) => Math.round(tempos[Math.min(tempos.length - 1, Math.floor(tempos.length * p))] || 0);
const erros = {};
for (const r of resultados.filter((r) => r.status !== 200)) erros[`${r.status} ${r.erro || ""}`.trim()] = (erros[`${r.status} ${r.erro || ""}`.trim()] || 0) + 1;
const numeros = ok.map((r) => r.numero);

console.table({
  pedidos: total, simultaneos, segundos: segundos.toFixed(1), "pedidos/s": (total / segundos).toFixed(1),
  gravados: ok.length, falhas: total - ok.length, "números repetidos": numeros.length - new Set(numeros).size,
  "mediana (ms)": pct(0.5), "p95 (ms)": pct(0.95), "máx (ms)": pct(1),
});
if (Object.keys(erros).length) console.log("Erros:", erros);
process.exit(ok.length === total && numeros.length === new Set(numeros).size ? 0 : 1);
