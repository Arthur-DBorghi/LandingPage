// Datas comemorativas (modelos/comum/festas.js): janelas de cada data,
// ativação forçada (?festa=), data simulada (?data=), faixa, enfeite e acessibilidade.
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const FESTAS = ["carnaval", "pascoa", "junina", "halloween", "natal", "ano-novo"];
const COM_LISTA = "/modelos/jiujitsu/index.html"; // tem <meta name="festas"> com todas as datas
const SEM_LISTA = "/modelos/barbearia/index.html"; // não tem: só liga forçando

test.beforeEach(({}, info) => {
  test.skip(info.project.name === "tablet", "computador e celular bastam");
});

test("Páscoa calculada certo em anos conhecidos", async ({ page }) => {
  await page.goto(COM_LISTA + "?festa=nenhuma");
  const datas = await page.evaluate(() =>
    [2025, 2026, 2027, 2028, 2030].map((ano) => (window as any).festas.pascoa(ano).toISOString().slice(0, 10)),
  );
  expect(datas).toEqual(["2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2030-04-21"]);
});

const DIAS: [string, string | null][] = [
  ["2027-02-05", "carnaval"], // sexta antes do Carnaval (terça 09/02)
  ["2027-02-10", "carnaval"], // quarta de cinzas
  ["2027-02-11", null],
  ["2027-03-14", "pascoa"], // 14 dias antes da Páscoa (28/03)
  ["2027-03-28", "pascoa"],
  ["2027-03-29", null],
  ["2027-06-01", "junina"],
  ["2027-07-15", "junina"],
  ["2027-07-16", null],
  ["2026-10-24", "halloween"],
  ["2026-11-01", null],
  ["2026-12-01", "natal"],
  ["2026-12-26", "natal"],
  ["2026-12-27", "ano-novo"],
  ["2027-01-02", "ano-novo"],
  ["2027-01-03", null],
];
for (const [dia, esperada] of DIAS) {
  test(`em ${dia} liga ${esperada ?? "nada"}`, async ({ page }) => {
    await page.goto(`${COM_LISTA}?data=${dia}`);
    if (esperada) await expect(page.locator("html")).toHaveAttribute("data-festa", esperada);
    else await expect(page.locator("html")).not.toHaveAttribute("data-festa", /.*/);
  });
}

test("sem a lista de datas, nada liga sozinho", async ({ page }) => {
  await page.goto(`${SEM_LISTA}?data=2026-12-10`);
  await expect(page.locator("html")).not.toHaveAttribute("data-festa", /.*/);
  await expect(page.locator(".festa-faixa")).toHaveCount(0);
  await expect(page.locator("#festas-css")).toHaveAttribute("media", "not all");
});

test("?festa= força qualquer data, com faixa, enfeite e CSS ligado", async ({ page }) => {
  await page.goto(`${SEM_LISTA}?festa=natal`);
  await expect(page.locator("html")).toHaveAttribute("data-festa", "natal");
  await expect(page.locator(".festa-faixa")).toContainText("Boas festas");
  await expect(page.locator(".hero .festa-enfeite")).toHaveCount(1);
  await expect(page.locator("#festas-css")).toHaveAttribute("media", "all");
});

test("texto próprio da data vira botão de WhatsApp", async ({ page }) => {
  await page.goto(`${COM_LISTA}?festa=natal`);
  await page.locator(".festa-faixa a").click();
  await expect(page.locator("#demo-mensagem")).toContainText("Vi no site: Natal no tatame");
});

test("fechar a faixa vale para a visita toda", async ({ page }) => {
  await page.goto(`${SEM_LISTA}?festa=carnaval`);
  await page.getByRole("button", { name: "Fechar aviso" }).click();
  await expect(page.locator(".festa-faixa")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".festa-faixa")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-festa", "carnaval"); // o enfeite continua
});

test("seletor da faixa de demonstração troca a data e o site completo mantém a escolha", async ({ page }) => {
  await page.goto("/modelos/jiujitsu-completo/index.html?festa=nenhuma");
  await page.locator(".demo-festa select").selectOption("junina");
  await expect(page).toHaveURL(/festa=junina/);
  await expect(page.locator("html")).toHaveAttribute("data-festa", "junina");
  await expect(page.locator('.nav a[href^="turmas.html"]')).toHaveAttribute("href", /festa=junina/);
});

test("partículas somem com \"reduzir movimento\"", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${SEM_LISTA}?festa=natal`);
  await expect(page.locator(".festa-faixa")).toBeVisible();
  await expect(page.locator(".festa-particulas")).toHaveCount(0);
});

for (const festa of FESTAS) {
  test(`${festa} · WCAG 2.1 AA e sem rolagem lateral`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const pagina of [COM_LISTA, SEM_LISTA, "/modelos/manicure-completo/servicos.html"]) {
      await page.goto(`${pagina}?festa=${festa}`);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(r.violations.map((v) => `${pagina}: ${v.id}`)).toEqual([]);
      const largura = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(largura).toBeLessThanOrEqual(0);
    }
  });
}

test("Páscoa, junina e Halloween têm animação própria (e nada com \"reduzir movimento\")", async ({ page }) => {
  await page.goto(`${SEM_LISTA}?festa=pascoa`);
  await expect(page.locator(".festa-faixa .festa-coelho")).toHaveCount(1);
  await page.goto(`${SEM_LISTA}?festa=junina`);
  expect(await page.locator(".festa-particulas span").count()).toBeGreaterThan(0);
  await page.goto(`${SEM_LISTA}?festa=halloween`);
  expect(await page.locator(".festa-particulas span").count()).toBeLessThanOrEqual(3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${SEM_LISTA}?festa=pascoa`);
  await expect(page.locator(".festa-coelho")).toHaveCount(0);
});
