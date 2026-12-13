// Todos os links internos e imagens de todas as páginas respondem (sem 404).
import { test, expect } from "@playwright/test";
import { todasAsPaginas } from "./apoio";

test("links internos e imagens funcionam", async ({ page, request }, info) => {
  test.skip(info.project.name !== "computador", "não depende do tamanho da tela");
  test.setTimeout(120_000);
  const vistos = new Set<string>();
  for (const pagina of todasAsPaginas()) {
    await page.goto(pagina);
    const alvos = await page.evaluate(() => [
      ...[...document.querySelectorAll<HTMLAnchorElement>("a[href]")].map((a) => a.href),
      ...[...document.querySelectorAll<HTMLImageElement>("img")].map((i) => i.currentSrc || i.src),
    ]);
    for (const a of alvos) {
      const u = new URL(a);
      if (u.origin !== new URL(page.url()).origin) continue;
      vistos.add(u.pathname + u.search);
    }
  }
  const quebrados: string[] = [];
  for (const u of vistos) {
    const r = await request.get(u, { maxRedirects: 3 });
    if (r.status() >= 400) quebrados.push(`${r.status()} ${u}`);
  }
  expect(quebrados).toEqual([]);
});
