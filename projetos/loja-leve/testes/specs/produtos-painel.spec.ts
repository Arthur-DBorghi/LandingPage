// Painel: incluir produto, enviar foto, editar textos e opções, voltar ao original e excluir.
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { PRODUTO_EDITADO } from "./apoio";

const JSON_H = { "Content-Type": "application/json" };
// PNG de 1×1 px: o painel reduz e converte no navegador antes de enviar
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test.describe.serial("produtos pelo editor do painel", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "computador", "um navegador basta (mexe no banco)"));
  const nome = `Suporte de tablet ${Date.now()}`;
  let slug = "";

  test("incluir produto com opções e escolhas; ele entra na loja e pode ser comprado", async ({ page, request }) => {
    await page.goto("/admin");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    await page.getByRole("button", { name: "Novo produto" }).click();
    const editor = page.locator("#produto-editor");
    await expect(editor).toBeVisible();
    await editor.getByLabel("Nome", { exact: true }).fill(nome);
    await editor.getByLabel("Categoria").selectOption("organizacao");
    await editor.getByLabel(/Resumo/).fill("Suporte de mesa para tablet ou livro de receitas, em madeira maciça.");
    await editor.getByLabel(/Detalhes/).fill("Inclinação de 60°\nCabe tablet de até 11 polegadas");
    await editor.locator("#pr-rotulo").fill("Tamanho");
    for (const [opcao, preco] of [["Pequeno", "79,90"], ["Grande", "99"]]) {
      await page.click("#pr-mais-opcao");
      await editor.locator(".pv-nome").last().fill(opcao);
      await editor.locator(".pv-preco").last().fill(preco);
    }
    await expect(page.locator("#pr-preco-campo")).toBeHidden(); // com opções, o preço vem delas
    await page.fill("#pr-escolha-nome", "Madeira");
    await page.fill("#pr-escolha-valores", "Cumaru\nJatobá");
    await editor.getByRole("button", { name: "Salvar produto" }).click();
    await expect(page.locator("#editor-status")).toContainText("Produto criado");

    const { produtos } = await (await request.get("/api/admin/produtos")).json();
    const criado = produtos.find((p: { nome: string }) => p.nome === nome);
    expect(criado).toMatchObject({ novo: true, ativo: true, categoria: "organizacao" });
    expect(criado.variacoes.map((v: { id: string }) => v.id)).toEqual(["pequeno", "grande"]);
    slug = criado.slug;

    const pagina = await request.get(`/loja/${slug}`);
    expect(pagina.status()).toBe(200);
    expect(await pagina.text()).toContain("79,90");
    const compra = await (await request.post("/api/loja/pedido", { data: {
      nome: "Compra Produto Novo", email: "novo@example.com", entrega: "retirada", itens: [{ s: slug, q: 1, v: "grande", e: "Jatobá" }],
    } })).json();
    expect(compra).toMatchObject({ ok: true, subtotal: 99 });
  });

  test("enviar foto: ela aparece na loja e pode virar a principal", async ({ page, request }) => {
    await page.goto("/admin");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    await page.locator(`[data-slug="${slug}"] [data-acao="editar"]`).click();
    for (const alt of ["Suporte de frente", "Suporte de lado"]) {
      await page.setInputFiles("#pr-foto-arquivo", { name: "foto.png", mimeType: "image/png", buffer: PNG });
      await page.fill("#pr-foto-alt", alt);
      await page.getByRole("button", { name: "Enviar foto" }).click();
      await expect(page.locator("#foto-status")).toHaveText("Foto enviada.");
    }
    await expect(page.locator("#pr-fotos-lista img")).toHaveCount(2);
    await page.getByRole("button", { name: /Tornar principal/ }).click();
    await expect(page.locator("#foto-status")).toHaveText("Foto principal trocada.");
    await expect(page.locator("#pr-fotos-lista img").first()).toHaveAttribute("alt", "Suporte de lado");

    const html = await (await request.get(`/loja/${slug}`)).text();
    const src = html.match(/src="(\/loja\/foto\/[a-f0-9-]{36}-600)"/)![1];
    expect(html).toContain('alt="Suporte de lado"');
    const foto = await request.get(src);
    expect(foto.status()).toBe(200);
    expect(foto.headers()["content-type"]).toMatch(/^image\/(webp|jpeg)$/);
    expect(foto.headers()["cache-control"]).toContain("immutable");
  });

  test("editar um produto do catálogo e voltar ao original", async ({ page, request }) => {
    await page.goto("/admin");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    await page.locator(`[data-slug="${PRODUTO_EDITADO}"] [data-acao="editar"]`).click();
    const editor = page.locator("#produto-editor");
    const nomeOriginal = await editor.getByLabel("Nome", { exact: true }).inputValue();
    await editor.getByLabel("Nome", { exact: true }).fill(`${nomeOriginal} (editado)`);
    await editor.getByRole("button", { name: "Salvar produto" }).click();
    await expect(page.locator("#editor-status")).toHaveText("Produto salvo.");
    await page.click("#editor-fechar");
    expect(await (await request.get(`/loja/${PRODUTO_EDITADO}`)).text()).toContain(`${nomeOriginal} (editado)`);

    await page.locator(`[data-slug="${PRODUTO_EDITADO}"] [data-acao="original"]`).click();
    await expect(page.locator("#produtos-status")).toContainText("voltou ao original");
    const html = await (await request.get(`/loja/${PRODUTO_EDITADO}`)).text();
    expect(html).toContain(`<h1>${nomeOriginal}</h1>`);
    expect(html).toContain("Código:"); // o código do catálogo continua
  });

  test("excluir produto criado no painel (os do catálogo não se excluem)", async ({ page, request }) => {
    const r = await (await request.post("/api/admin/produtos/novo", { headers: JSON_H, data: {
      nome: `Para excluir ${Date.now()}`, categoria: "cozinha", tipo: "venda", resumo: "Produto de teste que vai ser excluído.", preco: "10", ativo: false,
    } })).json();
    expect(r.ok).toBe(true);
    expect((await request.get(`/loja/${r.produto.slug}`)).status()).toBe(404); // criado desligado: fora da loja

    page.on("dialog", (d) => d.accept());
    await page.goto("/admin");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    await page.locator(`[data-slug="${r.produto.slug}"] [data-acao="excluir"]`).click();
    await expect(page.locator("#produtos-status")).toContainText("excluído");
    await expect(page.locator(`[data-slug="${r.produto.slug}"]`)).toHaveCount(0);

    const doCatalogo = await request.post(`/api/admin/produtos/${PRODUTO_EDITADO}/excluir`, { headers: JSON_H, data: {} });
    expect(doCatalogo.status()).toBe(400);
  });

  test("o servidor confere o produto enviado", async ({ request }) => {
    const base = { nome: "Produto válido", categoria: "cozinha", tipo: "venda", resumo: "Resumo com mais de dez letras." };
    const casos: [Record<string, unknown>, string][] = [
      [{ ...base, nome: "ab" }, "nome curto"],
      [{ ...base, categoria: "nao-existe" }, "categoria"],
      [{ ...base, resumo: "curto" }, "resumo"],
      [{ ...base, preco: "-5" }, "preço negativo"],
      [{ ...base, variacoes: [{ nome: "P", preco: "abc" }] }, "preço da opção"],
    ];
    for (const [dados, caso] of casos) {
      const r = await request.post("/api/admin/produtos/novo", { headers: JSON_H, data: dados });
      expect(r.status(), caso).toBe(400);
    }
    const foto = await request.post(`/api/admin/produtos/${PRODUTO_EDITADO}/fotos`, { headers: JSON_H, data: { p600: "bm9wZQ==", p1400: "bm9wZQ==" } });
    expect(foto.status()).toBe(400); // não é imagem
  });
});

for (const tema of ["escuro", "claro"] as const) {
  test(`editor de produto aberto · WCAG 2.1 AA · tema ${tema}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((t) => localStorage.setItem("tema", t), tema);
    await page.goto("/admin");
    await page.getByRole("tab", { name: "Produtos e preços" }).click();
    await page.locator(`[data-slug="${PRODUTO_EDITADO}"] [data-acao="editar"]`).click();
    await page.click("#pr-mais-opcao");
    await expect(page.locator("#produto-editor")).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
  });
}
