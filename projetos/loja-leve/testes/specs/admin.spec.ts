// Painel /admin: login pelo Cloudflare Access (conferência do token),
// pedidos (filtros, detalhe, andamento), produtos (ligar/desligar, preço)
// e proteção das alterações. O servidor de testes roda com ADMIN_SEM_LOGIN=1.
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type APIRequestContext } from "@playwright/test";
import { PRODUTO_DO_PAINEL, PRODUTO_SIMPLES } from "./apoio";

const JSON_H = { "Content-Type": "application/json" };

async function pedidoPago(request: APIRequestContext, nome: string) {
  const r = await (await request.post("/api/loja/pedido", { data: {
    nome, email: "painel@example.com", telefone: "(11) 97777-6666", cep: "06700000",
    rua: "Rua do Teste", numero: "10", bairro: "Centro", cidade: "Cotia", uf: "SP", itens: [{ s: PRODUTO_SIMPLES, q: 1 }],
  } })).json();
  expect(r.ok).toBe(true);
  await request.post("/api/loja/demo/aprovar", { data: { pedido: r.id, metodo: "pix" } });
  return r as { id: string; numero: number };
}

test.describe("login do Cloudflare Access", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "não depende da tela"));

  test("sem Access configurado, o painel fica fechado", async () => {
    const { verificarAcesso } = await import("../../src/admin/acesso.js");
    const req = new Request("https://loja.example/admin");
    expect((await verificarAcesso(req, {})).ok).toBe(false);
    expect((await verificarAcesso(req, { ADMIN_SEM_LOGIN: "1" })).ok).toBe(true);
    expect((await verificarAcesso(req, { ACCESS_EQUIPE: "equipe", ACCESS_AUD: "aud" })).ok).toBe(false); // sem token
  });

  test("token assinado pelo Access é aceito; outro público, vencido ou adulterado, não", async () => {
    const { verificarAcesso } = await import("../../src/admin/acesso.js");
    const par = await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    const jwk = { ...(await crypto.subtle.exportKey("jwk", par.publicKey)), kid: "chave-1" };
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ keys: [jwk] }))) as typeof fetch;
    const b64 = (o: object | Uint8Array) => Buffer.from(o instanceof Uint8Array ? o : JSON.stringify(o)).toString("base64url");
    async function token(dados: object) {
      const corpo = `${b64({ alg: "RS256", kid: "chave-1" })}.${b64(dados)}`;
      const ass = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", par.privateKey, new TextEncoder().encode(corpo)));
      return `${corpo}.${b64(ass)}`;
    }
    const env = { ACCESS_EQUIPE: "equipe-teste", ACCESS_AUD: "aud-certo" };
    const agora = Math.floor(Date.now() / 1000);
    const base = { aud: ["aud-certo"], iss: "https://equipe-teste.cloudflareaccess.com", exp: agora + 600, email: "dona@loja.com" };
    const pedir = async (t: string) => verificarAcesso(new Request("https://loja.example/admin", { headers: { "Cf-Access-Jwt-Assertion": t } }), env);
    try {
      const ok = await pedir(await token(base));
      expect(ok).toMatchObject({ ok: true, usuario: "dona@loja.com" });
      expect((await pedir(await token({ ...base, aud: ["outro"] }))).ok).toBe(false);
      expect((await pedir(await token({ ...base, exp: agora - 10 }))).ok).toBe(false);
      expect((await pedir(await token({ ...base, iss: "https://outra.cloudflareaccess.com" }))).ok).toBe(false);
      const t = await token(base);
      const adulterado = t.split(".").map((p, i) => (i === 1 ? b64({ ...base, email: "intruso@x.com" }) : p)).join(".");
      expect((await pedir(adulterado)).ok).toBe(false);
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });
});

test.describe("API do painel", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "não depende da tela"));

  test("alterações só em JSON e do próprio site", async ({ request }) => {
    const { id } = await pedidoPago(request, "Proteção Teste");
    const semJson = await request.post(`/api/admin/pedidos/${id}`, { form: { andamento: "enviado" } });
    expect(semJson.status()).toBe(415);
    const outroSite = await request.post(`/api/admin/pedidos/${id}`, { headers: { ...JSON_H, Origin: "https://malicioso.example" }, data: { andamento: "enviado" } });
    expect(outroSite.status()).toBe(403);
    const invalido = await request.post(`/api/admin/pedidos/${id}`, { headers: JSON_H, data: { andamento: "voando" } });
    expect(invalido.status()).toBe(400);
  });

  test("não dá para marcar como enviado um pedido que não foi pago", async ({ request }) => {
    const r = await (await request.post("/api/loja/pedido", { data: {
      nome: "Sem Pagar", email: "s@example.com", cep: "06700000", rua: "Rua", numero: "1", bairro: "Centro", cidade: "Cotia", itens: [{ s: PRODUTO_SIMPLES, q: 1 }],
    } })).json();
    const tentativa = await request.post(`/api/admin/pedidos/${r.id}`, { headers: JSON_H, data: { andamento: "enviado" } });
    expect(tentativa.status()).toBe(400);
  });

  test("planilha de pedidos sai em CSV com acentos", async ({ request }) => {
    await pedidoPago(request, "Conceição Planilha");
    const r = await request.get("/api/admin/pedidos.csv?filtro=todos&busca=Conceição");
    expect(r.headers()["content-type"]).toContain("text/csv");
    const texto = await r.text();
    expect(texto.charCodeAt(0)).toBe(0xfeff);
    expect(texto).toContain("Conceição Planilha");
  });
});

test.describe.serial("produtos pelo painel", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "um navegador basta (mexe no banco)"));
  test.afterAll(async ({ request }) => {
    await request.post(`/api/admin/produtos/${PRODUTO_DO_PAINEL}/original`, { headers: JSON_H, data: {} });
  });

  test("desligar tira da loja e do carrinho; religar devolve", async ({ page, request }) => {
    await page.goto("/admin");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    const item = page.locator(`[data-slug="${PRODUTO_DO_PAINEL}"]`);
    await item.locator('[data-acao="ativo"]').uncheck();
    await expect(item.locator(".interruptor")).toContainText("Fora da loja");

    expect((await request.get(`/loja/${PRODUTO_DO_PAINEL}`)).status()).toBe(404);
    const lista = await (await request.get("/api/loja/produtos")).json();
    expect(lista.some((p: { slug: string }) => p.slug === PRODUTO_DO_PAINEL)).toBe(false);
    const compra = await request.post("/api/loja/pedido", { data: {
      nome: "Item Desligado", email: "d@example.com", cep: "06700000", rua: "Rua", numero: "1", bairro: "Centro", cidade: "Cotia",
      itens: [{ s: PRODUTO_DO_PAINEL, q: 1 }],
    } });
    expect(compra.status()).toBe(400);

    await page.locator(`[data-slug="${PRODUTO_DO_PAINEL}"] [data-acao="ativo"]`).check();
    await expect(page.locator(`[data-slug="${PRODUTO_DO_PAINEL}"] .interruptor`)).toContainText("Na loja");
    expect((await request.get(`/loja/${PRODUTO_DO_PAINEL}`)).status()).toBe(200);
  });

  test("trocar o preço muda a loja na hora; voltar ao original desfaz", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    const item = page.locator(`[data-slug="${PRODUTO_DO_PAINEL}"]`);
    await item.locator("input[inputmode=decimal]").fill("87,50");
    await item.locator('[data-acao="salvar"]').click();
    await expect(page.locator("#produtos-status")).toContainText("preços salvos");
    await expect(page.locator(`[data-slug="${PRODUTO_DO_PAINEL}"]`)).toContainText("ajustado");

    await page.goto(`/loja/${PRODUTO_DO_PAINEL}`);
    await expect(page.locator(".produto-preco")).toContainText("87,50");

    await page.goto("/admin");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    await page.locator(`[data-slug="${PRODUTO_DO_PAINEL}"] [data-acao="original"]`).click();
    await expect(page.locator("#produtos-status")).toContainText("voltou ao original");
    await page.goto(`/loja/${PRODUTO_DO_PAINEL}`);
    await expect(page.locator(".produto-preco")).toContainText("99,00");
  });

  test("preço inválido é recusado", async ({ request }) => {
    const r = await request.post(`/api/admin/produtos/${PRODUTO_DO_PAINEL}`, { headers: JSON_H, data: { preco: "-3" } });
    expect(r.status()).toBe(400);
  });
});

test("pedido pago aparece em \"Para enviar\" e muda de lista ao sair para entrega", async ({ page, request }) => {
  const nome = `Entrega ${Date.now()}`;
  const { numero } = await pedidoPago(request, nome);
  await page.goto("/admin");
  await page.fill("#busca", String(numero));
  const linha = page.locator("#lista-pedidos tr", { hasText: nome });
  await expect(linha).toBeVisible();
  await linha.locator(".link-pedido").click();
  const dialogo = page.locator("#pedido-detalhe");
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toContainText(nome);
  await page.selectOption("#andamento", "enviado");
  await page.fill("#nota", "Teste: portaria");
  await dialogo.getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator("#detalhe-status")).toHaveText("Salvo.");
  await page.click("#detalhe-fechar");
  await expect(page.locator("#lista-pedidos")).not.toContainText(nome); // saiu de "Para enviar"
  await page.getByRole("button", { name: "Saíram para entrega" }).click();
  await expect(page.locator("#lista-pedidos tr", { hasText: nome })).toBeVisible();
});

for (const tema of ["escuro", "claro"] as const) {
  test(`painel com o detalhe aberto · WCAG 2.1 AA · tema ${tema}`, async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
    const nome = `Acessível ${tema} ${Date.now()}`;
    const { numero } = await pedidoPago(request, nome);
    await page.goto("/admin");
    await page.fill("#busca", String(numero));
    await page.locator("#lista-pedidos tr", { hasText: nome }).locator(".link-pedido").click();
    await expect(page.locator("#pedido-detalhe")).toContainText(nome);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
    await page.click("#detalhe-fechar");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    await expect(page.locator("#lista-produtos .admin-produto").first()).toBeVisible();
    const r2 = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r2.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
  });
}
