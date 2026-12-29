import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function responder(status, corpo) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function aliasesConfigurados() {
  const dados = JSON.parse(process.env.ROMA_LOGIN_ALIASES || "{}");

  if (!dados || Array.isArray(dados) || typeof dados !== "object") {
    throw Error("Configuração inválida");
  }

  const aliases = new Map();

  for (const [nome, email] of Object.entries(dados)) {
    const usuario = nome.trim().toLowerCase();

    if (
      !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(usuario) ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      aliases.has(usuario)
    ) {
      throw Error("Configuração inválida");
    }

    aliases.set(usuario, email.trim());
  }

  return aliases;
}

export async function POST(req) {
  const negado = () =>
    responder(401, { erro: "Credenciais inválidas" });

  const indisponivel = () =>
    responder(503, { erro: "Acesso temporariamente indisponível" });

  const origem = req.headers.get("origin");

  if (
    (origem && origem !== new URL(req.url).origin) ||
    /^(cross-site|same-site)$/.test(
      req.headers.get("sec-fetch-site") || ""
    )
  ) {
    return responder(403, { erro: "Origem não autorizada" });
  }

  if (
    !/^application\/json(?:\s*;|$)/i.test(
      req.headers.get("content-type") || ""
    )
  ) {
    return responder(415, { erro: "Formato inválido" });
  }

  const tamanho = Number(req.headers.get("content-length") || 0);

  if (!Number.isFinite(tamanho) || tamanho < 0 || tamanho > 4096) {
    return responder(413, { erro: "Requisição inválida" });
  }

  let entrada;

  try {
    const corpo = await req.text();

    if (new TextEncoder().encode(corpo).length > 4096) {
      return responder(413, { erro: "Requisição inválida" });
    }

    entrada = JSON.parse(corpo);
  } catch {
    return responder(400, { erro: "Requisição inválida" });
  }

  if (
    !entrada ||
    typeof entrada.usuario !== "string" ||
    typeof entrada.senha !== "string"
  ) {
    return negado();
  }

  const usuario = entrada.usuario.trim().toLowerCase();
  const senha = entrada.senha;

  if (
    !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(usuario) ||
    !senha ||
    senha.length > 1024
  ) {
    return negado();
  }

  try {
    const aliases = aliasesConfigurados();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!aliases.size || !url || !key) return indisponivel();

    const email = aliases.get(usuario);

    if (!email) return negado();

    const cliente = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      },
      global: {
        headers: {
          "X-Client-Info": "roma-wms-alias-login"
        }
      }
    });

    const { data, error } =
      await cliente.auth.signInWithPassword({
        email,
        password: senha
      });

    if (error) {
      if (error.status === 429) {
        return responder(429, { erro: "Muitas tentativas" });
      }

      if (error.status >= 500) return indisponivel();

      return negado();
    }

    const sessao = data?.session;

    if (!sessao?.access_token || !sessao?.refresh_token) {
      return negado();
    }

    return responder(200, {
      access_token: sessao.access_token,
      refresh_token: sessao.refresh_token
    });
  } catch {
    return indisponivel();
  }
}
