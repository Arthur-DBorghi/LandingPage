// Jeitos de receber: retirada na loja, valor fixo por região, distância e "a combinar".
import { test, expect } from "@playwright/test";
import { encherCarrinho, vigiarErros, PRODUTO_SIMPLES } from "./apoio";

test.describe("regras do frete (frete.js)", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "regra: não depende da tela"));

  test("região por faixa de CEP e por nome da cidade (sem acento conta igual)", async () => {
    const { regiaoDo } = await import("../../src/loja/frete.js");
    expect(regiaoDo("06709-150", null)?.nome).toBe("Cotia");
    expect(regiaoDo("06320000", "Carapicuiba")?.nome).toBe("Cidades vizinhas");
    expect(regiaoDo("01310100", "São Paulo")).toBeNull();
  });

  test("calcula região, grátis acima do valor, distância e a combinar", async () => {
    const { calcularFrete, DISTANCIA } = await import("../../src/loja/frete.js");
    const perto = { lat: -23.55, lng: -46.88, cidade: "Osasco", uf: "SP" };
    const longe = { lat: -22.9, lng: -47.06, cidade: "Campinas", uf: "SP" };

    const cotia = await calcularFrete("06700000", { subtotal: 10000, localizar: async () => null });
    expect(cotia).toMatchObject({ ok: true, tipo: "entrega", regra: "regiao", centavos: 2000, gratis: false });
    const gratis = await calcularFrete("06700000", { subtotal: 30000, localizar: async () => null });
    expect(gratis).toMatchObject({ tipo: "entrega", centavos: 0, gratis: true });

    const distancia = await calcularFrete("06010000", { localizar: async () => perto });
    expect(distancia).toMatchObject({ tipo: "entrega", regra: "distancia" });
    expect(distancia.centavos).toBeGreaterThanOrEqual(DISTANCIA.MINIMO * 100);

    expect((await calcularFrete("13010000", { localizar: async () => longe })).tipo).toBe("a_combinar");
    expect((await calcularFrete("99999999", { localizar: async () => ({ naoExiste: true }) })).ok).toBe(false);
    expect((await calcularFrete("123")).ok).toBe(false);
  });

  test("retirada não tem frete", async () => {
    const { freteRetirada } = await import("../../src/loja/frete.js");
    expect(freteRetirada()).toMatchObject({ ok: true, tipo: "retirada", centavos: 0 });
  });
});

test.describe("retirada pela API", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "API: não depende da tela"));

  test("pedido para retirar não pede endereço e não cobra frete", async ({ request }) => {
    const r = await (await request.post("/api/loja/pedido", { data: {
      nome: "Quem Retira", email: "retira@example.com", entrega: "retirada", itens: [{ s: PRODUTO_SIMPLES, q: 2 }],
    } })).json();
    expect(r).toMatchObject({ ok: true, entrega: "retirada", frete: 0 });
    expect(r.total).toBeCloseTo(r.subtotal, 2);
    const status = await (await request.get(`/api/loja/pedido/${r.id}`)).json();
    expect(status.entrega.modo).toBe("retirada");
    expect(status.entrega.endereco).toBeTruthy();
  });

  test("entrega continua exigindo CEP", async ({ request }) => {
    const r = await request.post("/api/loja/pedido", { data: { nome: "Sem Cep", email: "s@example.com", itens: [{ s: PRODUTO_SIMPLES, q: 1 }] } });
    expect(r.status()).toBe(400);
  });
});

test("compra com retirada na loja pelo checkout", async ({ page }) => {
  const erros = vigiarErros(page);
  await encherCarrinho(page);
  await page.goto("/loja/checkout");
  await page.waitForSelector('.checkout[data-estado="pronto"]');
  const subtotal = (await page.textContent("#resumo-subtotal"))!.trim();

  await page.getByLabel("Retirar na loja").check();
  await expect(page.locator("#ck-endereco")).toBeHidden();
  await expect(page.locator("#ck-retirada")).toBeVisible();
  await expect(page.locator("#resumo-frete")).toHaveText("retirada, grátis");
  await expect(page.locator("#resumo-total")).toHaveText(subtotal);

  await page.fill("#ck-nome", "Cliente Retirada");
  await page.fill("#ck-email", "retirada@example.com");
  await page.click("#form-checkout .botao");
  await expect(page.locator("#pagamento")).toBeVisible();
  await page.click('[data-demo="pix"]');
  await page.waitForURL(/\/loja\/pedido\//);
  await expect(page.locator("#pedido")).toHaveAttribute("data-estado", "pago", { timeout: 10_000 });
  await expect(page.locator("#pedido-entrega")).toContainText("Retirada na loja");
  await expect(page.locator("#pedido-total")).toHaveText(subtotal);
  expect(erros).toEqual([]);
});

test("voltar da retirada para a entrega pede o endereço de novo", async ({ page }) => {
  await encherCarrinho(page);
  await page.goto("/loja/checkout");
  await page.waitForSelector('.checkout[data-estado="pronto"]');
  await page.getByLabel("Retirar na loja").check();
  await page.getByLabel("Entrega no meu endereço").check();
  await expect(page.locator("#ck-endereco")).toBeVisible();
  await expect(page.locator("#ck-cep")).toBeEnabled();
});
