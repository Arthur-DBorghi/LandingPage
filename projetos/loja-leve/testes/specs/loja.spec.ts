// A compra inteira no modo protótipo: produto → carrinho → checkout → pagamento simulado → pedido pago.
import { test, expect } from "@playwright/test";
import { encherCarrinho, vigiarErros, PRODUTO_SIMPLES, PRODUTO_SOB_MEDIDA } from "./apoio";

test("compra completa com Pix simulado", async ({ page }) => {
  const erros = vigiarErros(page);
  await encherCarrinho(page);
  await page.goto("/loja/carrinho");
  await page.click('a[href="/loja/checkout"]');
  await page.waitForSelector('.checkout[data-estado="pronto"]');
  const total = (await page.textContent("#resumo-total"))!.trim();

  await page.click("#form-checkout .botao"); // vazio: o navegador barra
  await expect(page.locator("#pagamento")).toBeHidden();

  await page.fill("#ck-nome", "Cliente de Teste");
  await page.fill("#ck-email", "cliente@example.com");
  await page.fill("#ck-cep", "06700-000");
  await page.fill("#ck-rua", "Rua das Flores");
  await page.fill("#ck-numero", "100");
  await page.fill("#ck-bairro", "Centro");
  await page.fill("#ck-cidade", "Cotia");
  await page.click("#form-checkout .botao");
  await expect(page.locator("#pagamento")).toBeVisible();

  await page.click('[data-demo="pix"]');
  await page.waitForURL(/\/loja\/pedido\//);
  await expect(page.locator("#pedido")).toHaveAttribute("data-estado", "pago", { timeout: 10_000 });
  await expect(page.locator("#pedido-total")).toContainText(total.replace(/\s*\+.*$/, ""));
  expect(await page.evaluate(() => localStorage.getItem("loja-carrinho"))).toBeFalsy();
  expect(erros).toEqual([]);
});

test.describe("o servidor não confia no navegador", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "API: não depende da tela"));
  const comprador = { nome: "Teste", email: "t@example.com", telefone: "11999999999", cep: "06700000", endereco: "Rua Teste, 1 - Cotia" };

  test("preço enviado pelo navegador é ignorado", async ({ request }) => {
    const r = await request.post("/api/loja/pedido", { data: { ...comprador, itens: [{ s: PRODUTO_SIMPLES, q: 1, preco: 0.01 }] } });
    const j = await r.json();
    expect(j.ok).toBe(true);
    expect(j.total).toBeGreaterThan(1);
  });

  test("item sob medida não pode ser comprado", async ({ request }) => {
    const r = await request.post("/api/loja/pedido", { data: { ...comprador, itens: [{ s: PRODUTO_SOB_MEDIDA, q: 1 }] } });
    expect(r.ok()).toBe(false);
  });

  test("pedidos simultâneos recebem números diferentes", async ({ request }) => {
    const rs = await Promise.all(Array.from({ length: 40 }, (_, k) =>
      request.post("/api/loja/pedido", { data: { ...comprador, nome: `Pico ${k}`, itens: [{ s: PRODUTO_SIMPLES, q: 1 }] } }).then((r) => r.json())));
    expect(rs.every((j) => j.ok)).toBe(true);
    expect(new Set(rs.map((j) => j.numero)).size).toBe(40);
  });
});

test.describe("frete por distância (origem em marca.js)", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "API: não depende da tela"));

  test("regras de preço por distância", async () => {
    const { precoPorDistancia, REGRAS } = await import("../../src/loja/frete.js");
    expect(precoPorDistancia(0)).toBe(REGRAS.MINIMO * 100);
    expect(precoPorDistancia(20)! > precoPorDistancia(5)!).toBe(true);
    expect(precoPorDistancia(REGRAS.RAIO_MAX_KM + 1)).toBeNull();
  });

  test("CEP inválido é recusado", async ({ request }) => {
    const r = await request.get("/api/loja/frete?cep=123");
    expect(r.status()).toBe(400);
  });

  test("CEP de Osasco: entrega própria (ou a combinar se o serviço de CEP cair)", async ({ request }) => {
    const f = await (await request.get("/api/loja/frete?cep=06010000")).json();
    expect(f.ok).toBe(true);
    expect(["entrega", "a_combinar"]).toContain(f.tipo);
    if (f.tipo === "entrega") expect(f.valor).toBeGreaterThan(0);
  });

  test("total do pedido = itens + frete calculado no servidor", async ({ request }) => {
    const j = await (await request.post("/api/loja/pedido", { data: {
      nome: "Teste Frete", email: "f@example.com", cep: "06010000", endereco: "Rua Teste, 1 - Osasco",
      itens: [{ s: PRODUTO_SIMPLES, q: 1 }], frete: 0,
    } })).json();
    expect(j.ok).toBe(true);
    expect(j.total).toBeCloseTo(j.subtotal + (j.frete || 0), 2);
  });
});

test("endereço em partes vira uma linha no pedido", async ({ request }, info) => {
  test.skip(info.project.name !== "computador", "API: não depende da tela");
  const ok = await request.post("/api/loja/pedido", { data: {
    nome: "Teste", email: "t@example.com", cep: "06010000", rua: "Rua Teste", numero: "12", complemento: "apto 3",
    bairro: "Centro", cidade: "Osasco", uf: "SP", itens: [{ s: PRODUTO_SIMPLES, q: 1 }],
  } });
  expect((await ok.json()).ok).toBe(true);
  const semNumero = await request.post("/api/loja/pedido", { data: {
    nome: "Teste", email: "t@example.com", cep: "06010000", rua: "Rua Teste", numero: "", bairro: "Centro", cidade: "Osasco",
    itens: [{ s: PRODUTO_SIMPLES, q: 1 }],
  } });
  expect(semNumero.status()).toBe(400);
});
