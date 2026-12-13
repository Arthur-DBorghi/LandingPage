/* ==========================================================
   Fotos de produto enviadas pelo painel.
   - O navegador do painel já reduz a foto (1400 e 600 px de lado
     maior, WebP ou JPEG) antes de enviar: o Worker só confere e guarda.
   - Ficam no próprio banco D1 (tabelas fotos_produto e fotos_arquivo),
     em base64: não precisa de outro serviço nem de cartão cadastrado.
   - GET /loja/foto/<id>-<600|1400> serve a foto com cache de 1 ano
     (o id muda a cada envio, então a foto nunca fica velha no cache).
   ========================================================== */

export const MAX_FOTOS = 6;
const LIMITE = { 600: 300_000, 1400: 1_000_000 }; // bytes, depois de decodificar
const TIPOS = { "image/webp": "webp", "image/jpeg": "jpg" };

/** Tipo da imagem pelos primeiros bytes (não confia no que o navegador diz). */
function tipoDosBytes(b) {
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return null;
}

function bytesDoBase64(texto) {
  const limpo = String(texto || "").replace(/^data:[^,]*,/, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(limpo)) return null;
  try { return Uint8Array.from(atob(limpo), (c) => c.charCodeAt(0)); } catch { return null; }
}

/** Confere uma foto vinda do painel: { p600, p1400 } em base64, mesmo tipo, dentro do limite. */
export function conferirFoto(dados) {
  const b600 = bytesDoBase64(dados?.p600), b1400 = bytesDoBase64(dados?.p1400);
  if (!b600 || !b1400) return { erro: "Foto inválida. Tente de novo com um arquivo JPG, PNG ou WebP." };
  const tipo = tipoDosBytes(b1400);
  if (!tipo || tipoDosBytes(b600) !== tipo) return { erro: "Formato de foto não aceito. Use JPG, PNG ou WebP." };
  if (b600.length > LIMITE[600] || b1400.length > LIMITE[1400]) return { erro: "Foto grande demais mesmo depois de reduzida. Tente outra." };
  return { tipo, p600: String(dados.p600).replace(/^data:[^,]*,/, ""), p1400: String(dados.p1400).replace(/^data:[^,]*,/, ""), bytes: b600.length + b1400.length };
}

/** Guarda a foto e devolve o id. A foto nova vai para o fim da lista do produto. */
export async function guardarFoto(env, slug, foto, alt) {
  const id = crypto.randomUUID();
  const agora = Date.now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO fotos_produto (id, slug, ordem, alt, tipo, criado_em)
      VALUES (?, ?, (SELECT COALESCE(MAX(ordem), -1) + 1 FROM fotos_produto WHERE slug = ?), ?, ?, ?)`)
      .bind(id, slug, slug, alt || null, foto.tipo, agora),
    env.DB.prepare("INSERT INTO fotos_arquivo (foto_id, largura, dados) VALUES (?, 600, ?)").bind(id, foto.p600),
    env.DB.prepare("INSERT INTO fotos_arquivo (foto_id, largura, dados) VALUES (?, 1400, ?)").bind(id, foto.p1400),
  ]);
  return id;
}

export async function contarFotos(env, slug) {
  return (await env.DB.prepare("SELECT COUNT(*) AS n FROM fotos_produto WHERE slug = ?").bind(slug).first()).n;
}

export async function apagarFoto(env, id) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM fotos_arquivo WHERE foto_id = ?").bind(id),
    env.DB.prepare("DELETE FROM fotos_produto WHERE id = ?").bind(id),
  ]);
}

export async function apagarFotosDoProduto(env, slug) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM fotos_arquivo WHERE foto_id IN (SELECT id FROM fotos_produto WHERE slug = ?)").bind(slug),
    env.DB.prepare("DELETE FROM fotos_produto WHERE slug = ?").bind(slug),
  ]);
}

/** Põe a foto como a primeira do produto (a que aparece na lista da loja). */
export async function tornarPrincipal(env, id) {
  const f = await env.DB.prepare("SELECT slug FROM fotos_produto WHERE id = ?").bind(id).first();
  if (!f) return false;
  await env.DB.batch([
    env.DB.prepare("UPDATE fotos_produto SET ordem = ordem + 1 WHERE slug = ? AND id <> ?").bind(f.slug, id),
    env.DB.prepare("UPDATE fotos_produto SET ordem = 0 WHERE id = ?").bind(id),
  ]);
  return f.slug;
}

/** GET /loja/foto/<id>-<largura> */
export async function servirFoto(env, id, largura) {
  const chave = new Request(`https://fotos.loja.cache/${id}-${largura}`);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const guardada = cache && (await cache.match(chave).catch(() => null));
  if (guardada) return guardada;
  if (!env.DB) return new Response("Foto não encontrada", { status: 404 });

  const linha = await env.DB.prepare(`SELECT f.tipo, a.dados FROM fotos_produto f JOIN fotos_arquivo a ON a.foto_id = f.id
    WHERE f.id = ? AND a.largura = ?`).bind(id, largura).first();
  if (!linha) return new Response("Foto não encontrada", { status: 404, headers: { "Cache-Control": "no-store" } });
  const bytes = bytesDoBase64(linha.dados);
  const resposta = new Response(bytes, {
    headers: {
      "Content-Type": TIPOS[linha.tipo] ? linha.tipo : "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
  if (cache) await cache.put(chave, resposta.clone()).catch(() => {});
  return resposta;
}
