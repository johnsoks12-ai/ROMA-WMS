
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

export default function Home() {
  const [sessao, setSessao] = useState(null);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [materiais, setMateriais] = useState([]);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setErro("Configuração do Supabase incompleta.");
      setCarregando(false);
      return;
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setErro(error.message);
      setSessao(data?.session ?? null);
      setCarregando(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_evento, novaSessao) => {
        setSessao(novaSessao);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sessao || !supabase) {
      setMateriais([]);
      return;
    }

    let ativo = true;

    async function carregarMateriais() {
      setCarregando(true);
      setErro("");

      const todos = [];
      let inicio = 0;
      const tamanho = 500;

      while (ativo) {
        const { data, error } = await supabase
          .from("materiais")
          .select("id,codigo,descricao,variante")
          .order("codigo")
          .range(inicio, inicio + tamanho - 1);

        if (error) {
          if (ativo) setErro(error.message);
          break;
        }

        todos.push(...(data ?? []));
        if (!data || data.length < tamanho) break;
        inicio += tamanho;
      }

      if (ativo) {
        setMateriais(todos);
        setCarregando(false);
      }
    }

    carregarMateriais();
    return () => { ativo = false; };
  }, [sessao?.user?.id]);

  async function entrar(e) {
    e.preventDefault();
    if (!supabase) return;

    setErro("");
    setCarregando(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: senha,
    });

    if (error) setErro(error.message);
    setSenha("");
    setCarregando(false);
  }

  async function sair() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setErro(error.message);
  }

  const filtrados = materiais.filter((m) =>
    `${m.codigo ?? ""} ${m.descricao ?? ""} ${m.variante ?? ""}`
      .toLowerCase()
      .includes(busca.toLowerCase())
  );

  const campo = {
    width: "100%",
    padding: 14,
    borderRadius: 8,
    border: "1px solid #64748b",
    fontSize: 16,
    boxSizing: "border-box",
  };

  return (
    <main style={{
      minHeight: "100vh",
      background: "#101827",
      color: "white",
      padding: 24,
      fontFamily: "Arial, sans-serif",
    }}>
      <h1>ROMA WMS</h1>
      <p>Roma Dublados | Gestão de Almoxarifado</p>
      <hr style={{ borderColor: "#475569" }} />

      {!sessao ? (
        <section style={{ maxWidth: 420, marginTop: 35 }}>
          <h2>Acesso ao sistema</h2>
          <p>Entre com sua conta autorizada.</p>

          <form onSubmit={entrar} style={{
            display: "grid", gap: 14
          }}>
            <input
              style={campo}
              type="email"
              placeholder="E-mail"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              style={campo}
              type="password"
              placeholder="Senha"
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={carregando || !supabase}
              style={{
                ...campo,
                background: "#2563eb",
                color: "white",
                cursor: "pointer",
                fontWeight: "bold",
              }}
            >
              {carregando ? "Aguarde..." : "Entrar"}
            </button>
          </form>
        </section>
      ) : (
        <section style={{ marginTop: 30 }}>
          <p>Conectado: {sessao.user.email}</p>
          <button onClick={sair} style={{
            padding: 12,
            borderRadius: 8,
            cursor: "pointer",
          }}>
            Sair
          </button>

          <h2>Cadastro de materiais</h2>
          <p>Total carregado: {materiais.length}</p>

          <input
            style={campo}
            placeholder="Pesquisar código ou material"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />

          <div style={{ marginTop: 20 }}>
            {filtrados.map((m) => (
              <article key={m.id} style={{
                padding: 14,
                marginBottom: 10,
                background: "#1e293b",
                borderRadius: 8,
              }}>
                <strong>{m.codigo}</strong>
                <p>{m.descricao}</p>
                {m.variante && <small>{m.variante}</small>}
              </article>
            ))}
          </div>
        </section>
      )}

      {carregando && <p>Carregando...</p>}
      {erro && <p style={{ color: "#fca5a5" }}>Erro: {erro}</p>}
    </main>
  );
}
