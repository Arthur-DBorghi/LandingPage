// Demonstração pública: o /admin abre para qualquer um, só com pedidos de
// exemplo, e nada é salvo. Roda no segundo servidor de testes (VITRINE=1).
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { VITRINE } from "./apoio";

test.use({ baseURL: VITRINE });

test("painel abre sem login, com exemplos de entrega, retirada e desistência", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.locator(".faixa-demo")).toContainText("Painel de demonstração");
  await expect(page.locator(".faixa-alerta")).toHaveCount(0); // não é "painel sem login" de teste
  await expect(page.locator("#alerta-desistencias")).toBeVisible();
  await page.getByRole("button", { name: "Todos" }).click();
  await expect(page.locator("#lista-pedidos tr")).toHaveCount(7);
  await expect(page.locator("#lista-pedidos")).toContainText("retirada na loja");

  await page.locator("#lista-pedidos tr", { hasText: "Beatriz Lima" }).locator(".link-pedido").click();
  await expect(page.locator("#andamento option[value=enviado]")).toHaveText("Pronto para retirar");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator("#detalhe-status")).toContainText("nada é salvo");
  await expect(page.locator("#detalhe-status")).toHaveAttribute("data-tipo", "info");
});

test("editor de produto abre, mas não salva", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("tab", { name: "Produtos e preços" }).click();
  await page.locator('[data-acao="editar"]').first().click();
  await page.getByRole("button", { name: "Salvar produto" }).click();
  await expect(page.locator("#editor-status")).toContainText("nada é salvo");
});

test.describe("API da vitrine", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "API: não depende da tela"));

  test("toda alteração responde 409 e nada muda", async ({ request }) => {
    const { pedidos } = await (await request.get("/api/admin/pedidos?filtro=todos")).json();
    const r = await request.post(`/api/admin/pedidos/${pedidos[0].id}`, { headers: { "Content-Type": "application/json" }, data: { andamento: "entregue" } });
    expect(r.status()).toBe(409);
    expect((await r.json()).vitrine).toBe(true);
    const novo = await request.post("/api/admin/produtos/novo", { headers: { "Content-Type": "application/json" }, data: { nome: "Intruso" } });
    expect(novo.status()).toBe(409);
    const resumo = await (await request.get("/api/admin/resumo")).json();
    expect(resumo).toMatchObject({ ok: true, desistencias: 1 });
  });

  test("a vitrine só existe no modo demonstração", async () => {
    const { rotasAdmin } = await import("../../src/admin/rotas.js");
    const pedir = (env: Record<string, string>) => rotasAdmin(new Request("https://loja.example/api/admin/resumo"), env, new URL("https://loja.example/api/admin/resumo"));
    expect((await pedir({ PAINEL_VITRINE: "1" })).status).toBe(403); // loja de verdade: continua fechado
    expect((await pedir({ PAINEL_VITRINE: "1", LOJA_MODO_DEMO: "1" })).status).toBe(200);
  });
});

for (const tema of ["escuro", "claro"] as const) {
  test(`painel de demonstração · WCAG 2.1 AA · tema ${tema}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
    await page.goto("/admin");
    await page.getByRole("button", { name: "Desistências", exact: true }).click();
    await page.locator("#lista-pedidos .link-pedido").first().click();
    await expect(page.locator(".detalhe-desistencia")).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
  });
}
