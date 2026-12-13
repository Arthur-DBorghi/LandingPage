/* ==========================================================
   Entrega e frete da loja. VALORES DE EXEMPLO: cada cliente define
   os seus aqui (e a origem em src/loja/marca.js).

   Jeitos de receber:
   1. RETIRADA: o cliente busca na loja, sem frete. ativo: false
      desliga a opção no checkout.
   2. Entrega com valor fixo por REGIÃO: por faixa de CEP ou por nome
      de cidade. A primeira região que servir vale.
   3. Entrega por DISTÂNCIA: o que não caiu numa região é calculado
      pela distância em linha reta até ORIGEM_FRETE × FATOR_RUA
      (as ruas nunca vão em linha reta; 1,35 é uma média de cidade):
      BASE + km × POR_KM, arredondado para cima em R$ 1, com mínimo.
   Fora disso (longe demais, ou CEP que os serviços não localizam),
   o frete fica "a combinar": a loja cota e avisa por e-mail.

   gratisAcima (opcional, em R$): frete grátis quando os itens somam
   esse valor ou mais. Vale por região e na distância.
   ========================================================== */
import { ORIGEM_FRETE } from "./marca.js";
import { normalizar } from "./util.js";

export const ORIGEM = ORIGEM_FRETE;

export const RETIRADA = {
  ativo: true,
  local: "Ateliê Cerne, na Granja Viana (Cotia)",
  endereco: "Rua de Exemplo, 100 - Granja Viana, Cotia - SP",
  horario: "segunda a sexta, das 9h às 17h",
  prazo: "pronto para retirar em até 2 dias úteis depois da confirmação do pagamento",
};

export const REGIOES = [
  {
    nome: "Cotia",
    ceps: [["06700000", "06729999"]], // faixa de CEP da cidade (início e fim)
    valor: 20,
    gratisAcima: 300,
    prazo: "até 3 dias úteis depois da confirmação do pagamento",
  },
  {
    nome: "Cidades vizinhas",
    cidades: ["Carapicuíba", "Vargem Grande Paulista", "Embu das Artes", "Itapevi", "Jandira"],
    valor: 35,
    prazo: "até 4 dias úteis depois da confirmação do pagamento",
  },
];

export const DISTANCIA = {
  ativo: true,
  RAIO_MAX_KM: 60,   // entrega própria até aqui (pela estrada)
  BASE: 25,          // R$ fixos por entrega
  POR_KM: 2.2,       // R$ por km
  MINIMO: 30,        // R$
  FATOR_RUA: 1.35,
  gratisAcima: null,
  PRAZO: "até 5 dias úteis depois da confirmação do pagamento",
};
/** Nome antigo das regras de distância (mantido para quem já usa). */
export const REGRAS = DISTANCIA;

const DIAS_CACHE = 30;

/** Distância em km entre dois pontos (fórmula de haversine). */
export function distanciaKm(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Preço do frete para uma distância pela estrada (em km), em centavos; null = fora da área. */
export function precoPorDistancia(km) {
  if (!DISTANCIA.ativo || km > DISTANCIA.RAIO_MAX_KM) return null;
  const reais = Math.max(DISTANCIA.MINIMO, Math.ceil(DISTANCIA.BASE + km * DISTANCIA.POR_KM));
  return reais * 100;
}

/** Região de valor fixo para o CEP (e a cidade, se conhecida), ou null. */
export function regiaoDo(cep, cidade, regioes = REGIOES) {
  const c = String(cep || "").replace(/\D/g, "");
  const nomeCidade = normalizar(cidade);
  return regioes.find((r) =>
    (r.ceps || []).some(([ini, fim]) => c >= ini && c <= fim) ||
    (nomeCidade && (r.cidades || []).some((x) => normalizar(x) === nomeCidade))) || null;
}

/** Aplica o "frete grátis acima de". subtotal em centavos (ou null se não se sabe). */
function comGratis(centavos, gratisAcima, subtotal) {
  if (!gratisAcima || subtotal === null || subtotal === undefined) return { centavos, gratis: false };
  return subtotal >= gratisAcima * 100 ? { centavos: 0, gratis: true } : { centavos, gratis: false };
}

async function buscarJson(url) {
  const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(4000) });
  if (r.status === 404 || r.status === 400) return { naoExiste: true };
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
}

/** Localiza o CEP: devolve {lat, lng, cidade, uf}, {cidade, uf} (existe, sem coordenadas),
    {naoExiste} ou null (serviços fora do ar).
    1. AwesomeAPI: já traz as coordenadas.  2. ViaCEP: confirma se o CEP existe.
    3. BrasilAPI: segunda tentativa de coordenadas. */
async function localizarCep(cep) {
  let primeiroNaoAchou = false;
  try {
    const j = await buscarJson(`https://cep.awesomeapi.com.br/json/${cep}`);
    if (j.naoExiste) primeiroNaoAchou = true;
    else if (j.lat && j.lng) return { lat: Number(j.lat), lng: Number(j.lng), cidade: j.city, uf: j.state, rua: j.address || null, bairro: j.district || null };
  } catch (e) { console.warn(`frete: awesomeapi falhou para ${cep}: ${e.message}`); }

  let via = null;
  try {
    via = await buscarJson(`https://viacep.com.br/ws/${cep}/json/`);
    if (via.erro || via.naoExiste) return primeiroNaoAchou ? { naoExiste: true } : null;
  } catch (e) {
    // ViaCEP às vezes recusa chamadas vindas da Cloudflare: aí vale o "não achei" da AwesomeAPI
    console.warn(`frete: viacep falhou para ${cep}: ${e.message}`);
    if (primeiroNaoAchou) return { naoExiste: true };
  }

  try {
    const j = await buscarJson(`https://brasilapi.com.br/api/cep/v2/${cep}`);
    const c = j.location?.coordinates;
    if (c?.latitude && c?.longitude) return { lat: Number(c.latitude), lng: Number(c.longitude), cidade: j.city, uf: j.state, rua: j.street || via?.logradouro || null, bairro: j.neighborhood || via?.bairro || null };
  } catch (e) { console.warn(`frete: brasilapi falhou para ${cep}: ${e.message}`); }
  return via?.localidade ? { cidade: via.localidade, uf: via.uf, rua: via.logradouro || null, bairro: via.bairro || null } : null;
}

/** Busca o CEP com cache da Cloudflare (menos consultas e resposta mais rápida). */
async function localizarComCache(cep) {
  const chave = new Request(`https://frete.loja.cache/${cep}/v5`);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const guardado = cache && (await cache.match(chave).catch(() => null));
  if (guardado) return guardado.json();
  const local = await localizarCep(cep);
  if (cache && local && (local.lat || local.naoExiste)) { // só guarda resposta definitiva
    await cache.put(chave, new Response(JSON.stringify(local), { headers: { "Cache-Control": `max-age=${DIAS_CACHE * 86400}` } })).catch(() => {});
  }
  return local;
}

/** Retirada na loja: sem frete. null se a opção estiver desligada. */
export function freteRetirada() {
  if (!RETIRADA.ativo) return null;
  return { ok: true, tipo: "retirada", centavos: 0, detalhe: RETIRADA.local, prazo: RETIRADA.prazo, local: RETIRADA.local, endereco: RETIRADA.endereco, horario: RETIRADA.horario };
}

/**
 * Frete de entrega para um CEP (8 números). subtotal (centavos) liga o "grátis acima de".
 * Devolve { ok, tipo: "entrega" | "a_combinar", centavos, regra: "regiao" | "distancia",
 *           detalhe, km?, gratis?, prazo?, motivo?, cidade, uf, rua, bairro } ou { ok:false, erro }.
 * @param {string} cep
 * @param {{ subtotal?: number | null, localizar?: (cep: string) => Promise<any> }} [opcoes]
 * @returns {Promise<any>}
 */
export async function calcularFrete(cep, { subtotal = null, localizar = localizarComCache } = {}) {
  cep = String(cep || "").replace(/\D/g, "");
  if (!/^\d{8}$/.test(cep)) return { ok: false, erro: "Informe um CEP com 8 números." };

  const local = await localizar(cep);
  if (local?.naoExiste) return { ok: false, erro: "CEP não encontrado. Confira os números." };
  // rua e bairro vêm junto para o checkout preencher o endereço (CEP de cidade pequena pode não ter rua)
  const base = { ok: true, cidade: local?.cidade || null, uf: local?.uf || null, rua: local?.rua || null, bairro: local?.bairro || null };

  const regiao = regiaoDo(cep, local?.cidade);
  if (regiao) {
    const { centavos, gratis } = comGratis(regiao.valor * 100, regiao.gratisAcima, subtotal);
    return { ...base, tipo: "entrega", regra: "regiao", centavos, gratis, gratisAcima: regiao.gratisAcima || null,
      detalhe: `${regiao.nome}, valor fixo`, prazo: regiao.prazo || DISTANCIA.PRAZO };
  }

  if (!local?.lat) {
    return { ...base, tipo: "a_combinar", centavos: null, detalhe: "a combinar", motivo: "Não conseguimos calcular o frete para este CEP agora. Combinamos com você por e-mail." };
  }
  const km = Math.round(distanciaKm(ORIGEM, local) * DISTANCIA.FATOR_RUA);
  const preco = precoPorDistancia(km);
  if (preco === null) {
    return { ...base, tipo: "a_combinar", centavos: null, km, detalhe: "a combinar",
      motivo: `Fora da área de entrega própria (até ${DISTANCIA.RAIO_MAX_KM} km de ${ORIGEM.nome}). Cotamos a transportadora e combinamos com você por e-mail.` };
  }
  const { centavos, gratis } = comGratis(preco, DISTANCIA.gratisAcima, subtotal);
  return { ...base, tipo: "entrega", regra: "distancia", centavos, gratis, gratisAcima: DISTANCIA.gratisAcima || null, km,
    detalhe: `cerca de ${km} km`, prazo: DISTANCIA.PRAZO };
}
