// Acessibilidade com o axe-core, nas regras WCAG 2.1 níveis A e AA, nos dois temas.
// Roda com "reduzir movimento" ligado, para não pegar textos no meio da animação.
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { encherCarrinho, todasAsPaginas } from "./apoio";

async function problemas(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .disableRules(["region"])
    .analyze();
  return r.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`,
  );
}

for (const tema of ["escuro", "claro"] as const) {
  test.describe(`tema ${tema}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
    });

    for (const pagina of todasAsPaginas()) {
      test(`${pagina} · WCAG 2.1 AA`, async ({ page }) => {
        await page.goto(pagina);
        await page.waitForLoadState("networkidle");
        expect(await problemas(page)).toEqual([]);
      });
    }

    test("carrinho e checkout com itens · WCAG 2.1 AA", async ({ page }) => {
      await encherCarrinho(page);
      await page.goto("/loja/carrinho");
      await page.waitForSelector(".carrinho-item");
      expect(await problemas(page)).toEqual([]);
      await page.goto("/loja/checkout");
      await page.waitForSelector('.checkout[data-estado="pronto"]');
      expect(await problemas(page)).toEqual([]);
    });
  });
}
