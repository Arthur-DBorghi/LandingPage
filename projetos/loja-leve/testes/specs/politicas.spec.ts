// Políticas e o que o Decreto 7.962/2013 pede na tela: quem vende em todas as
// páginas, resumo das condições antes de pagar e a página de políticas.
import { test, expect } from "@playwright/test";
import { VENDEDOR, POLITICAS } from "../../src/loja/marca.js";
import { encherCarrinho } from "./apoio";

test("página de políticas tem quem vende e todas as seções", async ({ page }) => {
  await page.goto("/politicas");
  await expect(page.locator("h1")).toContainText("compra");
  for (const id of ["quem-vende", "compra", "entrega", "desistencia", "defeitos", "nota-fiscal", "privacidade", "atendimento"]) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
  const texto = await page.locator(".politicas-texto").innerText();
  expect(texto).toContain(VENDEDOR.documento.split(" ").slice(1).join(" "));
  expect(texto).toContain(VENDEDOR.endereco);
  expect(texto).toContain(`${POLITICAS.diasDesistencia} dias`);
  expect(texto).toContain("Retirada na loja");
});

for (const pagina of ["/", "/loja", "/loja/checkout", "/orcamento"]) {
  test(`${pagina}: rodapé identifica quem vende e leva às políticas`, async ({ page }) => {
    await page.goto(pagina);
    const rodape = page.locator("footer");
    await expect(rodape).toContainText(VENDEDOR.documento);
    await expect(rodape).toContainText(VENDEDOR.endereco);
    await expect(rodape.getByRole("link", { name: "Políticas da loja" })).toHaveAttribute("href", "/politicas");
  });
}

test("checkout mostra o resumo das condições antes de pagar", async ({ page }) => {
  await encherCarrinho(page);
  await page.goto("/loja/checkout");
  await page.waitForSelector('.checkout[data-estado="pronto"]');
  const condicoes = page.locator(".condicoes");
  await expect(condicoes).toContainText("Desistência");
  await expect(condicoes).toContainText(VENDEDOR.documento);
  await expect(page.locator(".aceite a")).toHaveAttribute("href", "/politicas");
  await expect(page.locator(".aviso-demo")).toBeVisible(); // demonstração: pede dados de exemplo
});
