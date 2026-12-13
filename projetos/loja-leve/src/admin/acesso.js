/* ==========================================================
   Quem pode abrir o painel /admin.

   No ar, o painel fica atrás do Cloudflare Access (Zero Trust →
   Access → Applications, um app "self-hosted" para o caminho /admin
   e outro para /api/admin). O Access pede o login antes de a
   requisição chegar aqui e manda um token assinado no cabeçalho
   Cf-Access-Jwt-Assertion. Este código confere esse token de novo
   (assinatura, público e validade), para o painel nunca ficar aberto
   se alguém esquecer de proteger um dos caminhos.

   Variáveis (wrangler.jsonc → vars):
   - ACCESS_EQUIPE: nome da equipe do Zero Trust (o "xxx" de
     xxx.cloudflareaccess.com).
   - ACCESS_AUD: "Application Audience (AUD) Tag" do app do Access.
   Sem as duas, o painel fica fechado (403), a não ser com
   ADMIN_SEM_LOGIN = "1", que só existe para os testes locais e para
   experimentar a demonstração sem dado real. Nunca usar com cliente.
   ========================================================== */

let chavesEmCache = null; // { equipe, expira, chaves: Map(kid → CryptoKey) }

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const lerJson = (parte) => JSON.parse(new TextDecoder().decode(b64url(parte)));

async function chavesDoAccess(equipe) {
  if (chavesEmCache && chavesEmCache.equipe === equipe && chavesEmCache.expira > Date.now()) return chavesEmCache.chaves;
  const r = await fetch(`https://${equipe}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error(`certificados do Access: HTTP ${r.status}`);
  const { keys = [] } = await r.json();
  const chaves = new Map();
  for (const jwk of keys) {
    if (jwk.kty !== "RSA") continue;
    chaves.set(jwk.kid, await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
  }
  chavesEmCache = { equipe, expira: Date.now() + 60 * 60 * 1000, chaves };
  return chaves;
}

function tokenDa(request) {
  const cabecalho = request.headers.get("Cf-Access-Jwt-Assertion");
  if (cabecalho) return cabecalho;
  const cookie = request.headers.get("Cookie") || "";
  const m = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return m ? m[1] : null;
}

/**
 * @returns {Promise<{ ok: true, usuario: string, semLogin?: boolean } | { ok: false, motivo: string }>}
 */
export async function verificarAcesso(request, env) {
  const equipe = env.ACCESS_EQUIPE, aud = env.ACCESS_AUD;
  if (!equipe || !aud) {
    if (env.ADMIN_SEM_LOGIN === "1") return { ok: true, usuario: "sem login (demonstração)", semLogin: true };
    return { ok: false, motivo: "O painel ainda não está protegido: configure o Cloudflare Access (ACCESS_EQUIPE e ACCESS_AUD)." };
  }
  const token = tokenDa(request);
  if (!token) return { ok: false, motivo: "Entre pelo login do Cloudflare Access." };
  const partes = token.split(".");
  if (partes.length !== 3) return { ok: false, motivo: "Login inválido." };
  try {
    const cab = lerJson(partes[0]);
    const dados = lerJson(partes[1]);
    const chave = (await chavesDoAccess(equipe)).get(cab.kid);
    if (!chave || cab.alg !== "RS256") return { ok: false, motivo: "Login inválido." };
    const valido = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", chave, b64url(partes[2]), new TextEncoder().encode(`${partes[0]}.${partes[1]}`));
    if (!valido) return { ok: false, motivo: "Login inválido." };
    const auds = Array.isArray(dados.aud) ? dados.aud : [dados.aud];
    if (!auds.includes(aud)) return { ok: false, motivo: "Login de outro aplicativo." };
    if (dados.iss !== `https://${equipe}.cloudflareaccess.com`) return { ok: false, motivo: "Login de outra equipe." };
    const agora = Math.floor(Date.now() / 1000);
    if (typeof dados.exp !== "number" || dados.exp < agora) return { ok: false, motivo: "Login expirado. Recarregue a página." };
    return { ok: true, usuario: dados.email || dados.sub || "desconhecido" };
  } catch (e) {
    console.error("admin: falha ao conferir o login do Access", e.message);
    return { ok: false, motivo: "Não foi possível conferir o login agora." };
  }
}
