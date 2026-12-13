// Cada página abre sem erro, sem rolagem lateral e com título, descrição e um h1.
import { test, expect } from "@playwright/test";
import { todasAsPaginas, vigiarErros } from "./apoio";

for (const pagina of todasAsPaginas()) {
  test(`${pagina} abre sem erros`, async ({ page }) => {
    const erros = vigiarErros(page);
    const r = await page.goto(pagina);
    expect(r?.status()).toBe(200);
    await expect(page).toHaveTitle(/Cerne/);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.locator('meta[name="description"]').getAttribute("content")).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.waitForLoadState("networkidle");
    expect(erros).toEqual([]);
  });
}

test("endereço inexistente devolve 404 com página própria", async ({ page }) => {
  const r = await page.goto("/nao-existe");
  expect(r?.status()).toBe(404);
  await expect(page.locator("h1")).toBeVisible();
});

test("modo claro e escuro alternam e ficam lembrados", async ({ page }) => {
  await page.goto("/");
  const antes = await page.locator("html").getAttribute("data-tema");
  await page.locator(".botao-tema").first().click();
  // a troca acontece dentro da transição de tela (um quadro depois do clique)
  await expect(page.locator("html")).not.toHaveAttribute("data-tema", antes!);
  const depois = await page.locator("html").getAttribute("data-tema");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-tema", depois!);
});
