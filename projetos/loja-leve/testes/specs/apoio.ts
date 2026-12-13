// Funções de apoio usadas pelos testes.
import { expect, type Page } from "@playwright/test";
import { PRODUTOS } from "../../src/loja/catalogo.js";

export const PRODUTO_COM_OPCOES = "tabua-de-corte-classica";
export const PRODUTO_SIMPLES = "kit-colheres-de-pau";
export const PRODUTO_SOB_MEDIDA = "mesa-de-jantar-sob-medida";
/** Produto que os testes do painel ligam, desligam e mudam de preço (fica fora das outras listas). */
export const PRODUTO_DO_PAINEL = "cabideiro-de-parede";

/** Todas as páginas: o site, a loja (lista, cada produto, carrinho, checkout) e o painel. */
export function todasAsPaginas(): string[] {
  return [
    "/", "/orcamento", "/obrigado",
    "/loja", "/loja?categoria=cozinha", "/loja/carrinho", "/loja/checkout",
    ...PRODUTOS.filter((p: { slug: string }) => p.slug !== PRODUTO_DO_PAINEL).map((p: { slug: string }) => `/loja/${p.slug}`),
    "/admin",
  ];
}

/** Guarda erros de console, erros de script e arquivos que não carregaram. */
export function vigiarErros(page: Page): string[] {
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(`erro de script: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("404")) erros.push(`console: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("/nao-existe")) erros.push(`${r.status()} ${r.url()}`);
  });
  return erros;
}

/** Põe dois itens no carrinho pelo caminho normal (página do produto). */
export async function encherCarrinho(page: Page) {
  await page.goto(`/loja/${PRODUTO_COM_OPCOES}`);
  await page.selectOption("#variacao", { index: 1 });
  await page.selectOption("#escolha", { index: 1 });
  await page.fill("#quantidade", "2");
  await page.click(".form-carrinho .botao");
  await page.goto(`/loja/${PRODUTO_SIMPLES}`);
  await page.click(".form-carrinho .botao");
  await expect(page.locator(".botao-carrinho .carrinho-qtd")).toHaveText("3");
}
