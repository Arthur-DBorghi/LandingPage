// Desistência da compra pela página do pedido (Decreto 7.962/2013, art. 5º):
// o cliente pede ali mesmo, recebe a confirmação na hora e a loja vê no painel.
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { pedidoPagoApi, PRODUTO_SIMPLES } from "./apoio";

test("cliente desiste pela página do pedido e a loja vê no painel", async ({ page, request }) => {
  const nome = `Desiste ${Date.now()}`;
  const email = `desiste${Date.now()}@example.com`;
  const p = await pedidoPagoApi(request, { nome, email });

  await page.goto(`/loja/pedido/${p.id}`);
  await expect(page.locator("#pedido")).toHaveAttribute("data-estado", "pago");
  const secao = page.locator("#desistencia");
  await expect(secao).toBeVisible();
  await secao.getByText("Quero desistir desta compra").click();

  await page.fill("#des-email", "outro@example.com");
  await page.click("#form-desistencia button");
  await expect(page.locator("#desistencia-status")).toContainText("não confere");

  await page.fill("#des-email", email.toUpperCase()); // maiúsculas não importam
  await page.fill("#des-motivo", "Mudei de ideia");
  await page.click("#form-desistencia button");
  await expect(page.locator("#desistencia-feita")).toContainText(`protocolo D-${p.numero}`);
  await expect(page.locator("#desistencia-feita")).toBeFocused();

  await page.reload(); // a confirmação continua lá
  await expect(page.locator("#desistencia-feita")).toContainText("Recebemos o seu pedido de desistência");
  await expect(page.locator("#desistencia-abrir")).toBeHidden();

  await page.goto("/admin");
  await expect(page.locator("#alerta-desistencias")).toBeVisible();
  await page.locator("#alerta-desistencias button").click();
  const linha = page.locator("#lista-pedidos tr", { hasText: nome });
  await expect(linha).toContainText("Desistência");
  await linha.locator(".link-pedido").click();
  const caixa = page.locator(".detalhe-desistencia");
  await expect(caixa).toContainText("Mudei de ideia");
  await expect(caixa.getByRole("link", { name: "por e-mail" })).toHaveAttribute("href", /^mailto:/);

  await page.selectOption("#andamento", "cancelado");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator("#detalhe-status")).toHaveText("Salvo.");
  await page.click("#detalhe-fechar");
  await expect(page.locator("#lista-pedidos")).not.toContainText(nome); // saiu das desistências abertas
});

test.describe("regras da desistência", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "API: não depende da tela"));

  test("pedido não pago não tem desistência; pedido pago aceita uma vez só", async ({ request }) => {
    const r = await (await request.post("/api/loja/pedido", { data: {
      nome: "Ainda Não Pagou", email: "np@example.com", cep: "06700000", rua: "Rua", numero: "1", bairro: "Centro", cidade: "Cotia",
      itens: [{ s: PRODUTO_SIMPLES, q: 1 }],
    } })).json();
    expect((await (await request.get(`/api/loja/pedido/${r.id}`)).json()).podeDesistir).toBe(false);
    const naoPago = await request.post(`/api/loja/pedido/${r.id}/desistencia`, { data: { email: "np@example.com" } });
    expect(naoPago.status()).toBe(400);

    const pago = await pedidoPagoApi(request, { email: "uma@example.com" });
    const primeira = await (await request.post(`/api/loja/pedido/${pago.id}/desistencia`, { data: { email: "uma@example.com" } })).json();
    const segunda = await (await request.post(`/api/loja/pedido/${pago.id}/desistencia`, { data: { email: "uma@example.com" } })).json();
    expect(primeira.ok).toBe(true);
    expect(segunda).toMatchObject({ ok: true, jaPedido: true, desistenciaEm: primeira.desistenciaEm });
  });

  test("pedido de desistência só do próprio site", async ({ request }) => {
    const pago = await pedidoPagoApi(request, { email: "origem@example.com" });
    const r = await request.post(`/api/loja/pedido/${pago.id}/desistencia`, {
      headers: { Origin: "https://malicioso.example" }, data: { email: "origem@example.com" },
    });
    expect(r.status()).toBe(403);
  });

  test("pedido com desistência sai de \"para enviar\"", async ({ request }) => {
    const pago = await pedidoPagoApi(request, { nome: `Fila ${Date.now()}`, email: "fila@example.com" });
    const antes = await (await request.get(`/api/admin/pedidos?filtro=enviar&busca=${pago.numero}`)).json();
    expect(antes.pedidos).toHaveLength(1);
    await request.post(`/api/loja/pedido/${pago.id}/desistencia`, { data: { email: "fila@example.com" } });
    const depois = await (await request.get(`/api/admin/pedidos?filtro=enviar&busca=${pago.numero}`)).json();
    expect(depois.pedidos).toHaveLength(0);
  });

  test("demonstração apaga pedidos de visitantes com mais de 7 dias", async () => {
    const { apagarDemoAntigos, DIAS_DEMO } = await import("../../src/loja/pedidos.js");
    const comandos: { sql: string; valores: unknown[] }[] = [];
    const DB = {
      prepare: (sql: string) => ({ bind: (...valores: unknown[]) => ({ sql, valores }) }),
      batch: async (lista: { sql: string; valores: unknown[] }[]) => { comandos.push(...lista); return []; },
    };
    const agora = Date.UTC(2026, 11, 13);
    await apagarDemoAntigos({ DB }, agora);
    expect(comandos).toHaveLength(3);
    expect(comandos.every((c) => c.sql.includes("demo = 1") && c.valores[0] === agora - DIAS_DEMO * 86400000)).toBe(true);
  });
});

for (const tema of ["escuro", "claro"] as const) {
  test(`página do pedido com a desistência aberta · WCAG 2.1 AA · tema ${tema}`, async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
    const p = await pedidoPagoApi(request, { email: "a11y@example.com" });
    await page.goto(`/loja/pedido/${p.id}`);
    await page.getByText("Quero desistir desta compra").click();
    await page.click("#form-desistencia button"); // vazio: mostra o erro do navegador, sem enviar
    await page.waitForLoadState("networkidle");
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
  });
}
