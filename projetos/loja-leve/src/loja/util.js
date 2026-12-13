/* Funções pequenas usadas no Worker inteiro (loja, pedidos e painel).
   Ficam fora de paginas.js para o painel e os testes poderem usar sem
   carregar o modelo HTML das páginas. */

const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const reais = (v) => REAIS.format(v);

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Texto sem acento, em minúsculas e sem espaço nas pontas (para comparar nomes de cidade). */
export const normalizar = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** "Tábua de Corte G" → "tabua-de-corte-g" (endereço de produto e id de opção). */
export const slugificar = (s, max = 60) => normalizar(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/, "");

/** Data e hora de Brasília, ex.: "13/12/2026 às 19:40". */
export function dataHora(ms) {
  const f = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  return f.format(ms).replace(", ", " às ");
}
