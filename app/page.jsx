
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

export default function Home() {
  const [materiais, setMateriais] = useState([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    async function carregar() {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (!url || !chave) {
        setErro("Configuração do Supabase incompleta.");
        setCarregando(false);
        return;
      }

      const supabase = createClient(url, chave);

      const { data, error } = await supabase
        .from("materiais")
        .select("codigo, descricao, variante, unidade")
        .order("descricao")
        .limit(1000);

      if (error) setErro(error.message);
      else setMateriais(data || []);

      setCarregando(false);
    }

    carregar();
  }, []);

  const filtrados = materiais.filter((m) =>
    `${m.codigo} ${m.descricao} ${m.variante || ""}`
      .toLowerCase()
      .includes(busca.toLowerCase())
  );

  return (
    <main style={{
      minHeight: "100vh",
      background: "#101827",
      color: "white",
      padding: "24px",
      fontFamily: "Arial, sans-serif"
    }}>
      <h1>ROMA WMS</h1>
      <p>Roma Dublados | Gestão de Almoxarifado</p>
      <hr />

      <h2>Cadastro de materiais</h2>

      <p>Total carregado: {materiais.length}</p>

      <input
        placeholder="Pesquisar código ou material"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        style={{
          padding: "12px",
          width: "100%",
          maxWidth: "500px",
          boxSizing: "border-box",
          borderRadius: "8px"
        }}
      />

      {carregando && <p>Carregando materiais...</p>}
      {erro && <p style={{ color: "#ff9999" }}>Erro: {erro}</p>}

      {filtrados.map((m, i) => (
        <div key={`${m.codigo}-${i}`} style={{
          padding: "14px",
          borderBottom: "1px solid #344054"
        }}>
          <strong>{m.descricao}</strong>
          <p>Código: {m.codigo}</p>
          <p>Variante: {m.variante || "—"}</p>
          <p>Unidade: {m.unidade || "—"}</p>
        </div>
      ))}
    </main>
  );
}
