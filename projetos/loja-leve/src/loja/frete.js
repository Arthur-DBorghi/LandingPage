/* Frete da loja: entrega própria saindo de ORIGEM_FRETE (src/loja/marca.js).

   Como calcula:
   1. Localiza o CEP do cliente (latitude/longitude) em serviços públicos de CEP.
   2. Mede a distância em linha reta até a origem e multiplica por FATOR_RUA
      (as ruas nunca vão em linha reta; 1,35 é uma média comum em cidade).
   3. Preço = BASE + km × POR_KM, arredondado para cima em R$ 1, com mínimo.
   4. Acima de RAIO_MAX_KM, ou se o CEP não for localizado, fica "a combinar"
      (a loja cota transportadora e avisa por e-mail).

   VALORES DE EXEMPLO: cada cliente define os seus. Mudar só aqui. */
import { ORIGEM_FRETE } from "./marca.js";

export const ORIGEM = ORIGEM_FRETE;
export const REGRAS = {
  RAIO_MAX_KM: 60,        // entrega própria até aqui (pela estrada)
  BASE: 25,               // R$ fixos por entrega
  POR_KM: 2.2,            // R$ por km
  MINIMO: 30,             // R$
  FATOR_RUA: 1.35,
  PRAZO: "até 5 dias úteis depois da confirmação do pagamento",
};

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
  if (km > REGRAS.RAIO_MAX_KM) return null;
  const reais = Math.max(REGRAS.MINIMO, Math.ceil(REGRAS.BASE + km * REGRAS.POR_KM));
  return reais * 100;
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

/** Calcula o frete de um CEP (8 números).
    Devolve { ok, tipo: "entrega" | "a_combinar", centavos, km, cidade, uf, prazo, motivo } ou { ok:false, erro }. */
export async function calcularFrete(cep) {
  cep = String(cep || "").replace(/\D/g, "");
  if (!/^\d{8}$/.test(cep)) return { ok: false, erro: "Informe um CEP com 8 números." };

  // Guarda o resultado por CEP no cache da Cloudflare: menos consultas e resposta mais rápida
  const chave = new Request(`https://frete.loja.cache/${cep}/v5`);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const guardado = cache && (await cache.match(chave).catch(() => null));
  let local = guardado ? await guardado.json() : await localizarCep(cep);
  if (!guardado && cache && local && (local.lat || local.naoExiste)) { // só guarda resposta definitiva
    await cache.put(chave, new Response(JSON.stringify(local), { headers: { "Cache-Control": `max-age=${DIAS_CACHE * 86400}` } })).catch(() => {});
  }

  if (local?.naoExiste) return { ok: false, erro: "CEP não encontrado. Confira os números." };
  // rua e bairro vêm junto para o checkout preencher o endereço (CEP de cidade pequena pode não ter rua)
  const base = { ok: true, cidade: local?.cidade || null, uf: local?.uf || null, rua: local?.rua || null, bairro: local?.bairro || null };
  if (!local?.lat) {
    return { ...base, tipo: "a_combinar", centavos: null, motivo: "Não conseguimos calcular o frete para este CEP agora. Combinamos com você por e-mail." };
  }
  const km = Math.round(distanciaKm(ORIGEM, local) * REGRAS.FATOR_RUA);
  const centavos = precoPorDistancia(km);
  if (centavos === null) {
    return { ...base, tipo: "a_combinar", centavos: null, km, motivo: `Fora da área de entrega própria (até ${REGRAS.RAIO_MAX_KM} km de ${ORIGEM.nome}). Cotamos a transportadora e combinamos com você por e-mail.` };
  }
  return { ...base, tipo: "entrega", centavos, km, prazo: REGRAS.PRAZO };
}
