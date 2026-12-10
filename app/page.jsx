"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;
const PAGE_SIZE = 500;
// Planta fornecida pela Roma Dublados; incorporada para publicar apenas o page.jsx.
const PLANTA_ROMA = "data:image/webp;base64,UklGRuzFAwBXRUJQVlA4WAoAAAAgAAAA/wUAXwMASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDgg/sMDADDVCp0BKgAGYAM+bSySRiQiqKYrc94xEA2JTatzy23nP8nmb/D/1ftJ8u/3v7G6xOreU1/N4Puq/9v0Nf87+13pz/xeiZ1G+oc7X/z9NP9L5+bEU3NxNhZ+Mfx9ffqXloc1/uvg3/L/st5H3qn+D/6HuBfy7+yf7f1c/6/u1+4/638gP0A+wL+j/2//pf338nveB5megB5iP+z6In69/v/YA/WX1Cf6H7d+kL91/4X/w/2HuR/ZP/2f5ntm+E+rP9VExvl77/s/mb+bXzo8p+IHw/8l/n/9

const fieldStyle = {
  width: "100%", padding: 13, borderRadius: 5, border: "1px solid #3e91b6",
  fontSize: 16, boxSizing: "border-box", background: "#e5f5ff", color: "#10233e",
};
const cardStyle = { padding: 20, background: "linear-gradient(135deg, rgba(13,42,72,.95), rgba(3,17,35,.97))", border: "1px solid rgba(64,185,255,.36)", boxShadow: "0 8px 24px rgba(0,0,0,.2)", borderRadius: 4, marginBottom: 12 };

async function fetchAll(table, columns, orderColumn) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase.from(table).select(columns)
      .order(orderColumn).range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export default function Home() {
  const [sessao, setSessao] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [materiais, setMateriais] = useState([]);
  const [enderecos, setEnderecos] = useState([]);
  const [vinculos, setVinculos] = useState([]);
  const [saldos, setSaldos] = useState([]);
  const [classificacoes, setClassificacoes] = useState([]);
  const [grupos, setGrupos] = useState([]);
  const [familiaSelecionada, setFamiliaSelecionada] = useState("");
  const [recarregar, setRecarregar] = useState(0);
  const [busca, setBusca] = useState("");
  const [buscaEndereco, setBuscaEndereco] = useState("");
  const [aba, setAba] = useState("materiais");
  const [plantaAmpliada, setPlantaAmpliada] = useState(false);
  const [erro, setErro] = useState("");
  const [avisos, setAvisos] = useState([]);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setErro("Configuração do Supabase incompleta.");
      setAuthReady(true);
      return;
    }
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setErro(error.message);
      setSessao(data?.session ?? null);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      if (mounted) setSessao(next);
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!sessao?.user?.id || !supabase) {
      setMateriais([]); setEnderecos([]); setVinculos([]); setSaldos([]); setClassificacoes([]); setGrupos([]); return;
    }
    let mounted = true;
    async function load() {
      setCarregando(true); setErro(""); setAvisos([]);
      const results = await Promise.allSettled([
        fetchAll("materiais", "id,codigo,descricao,variante", "codigo"),
        fetchAll("enderecos", "id,codigo,area,descricao,confirmado,ativo", "codigo"),
        fetchAll("vinculos_propostos", "codigo_material,codigo_endereco,situacao", "codigo_endereco"),
        fetchAll("saldos", "material_id,endereco_id,quantidade", "endereco_id"),
        fetchAll("roma_classificacao_materiais", "codigo_material,grupo_id,situacao", "codigo_material"),
        fetchAll("roma_grupos_materiais", "id,nome", "id"),
      ]);
      if (!mounted) return;
      const warnings = [];
      const setters = [setMateriais, setEnderecos, setVinculos, setSaldos, setClassificacoes, setGrupos];
      results.forEach((result, index) => {
        if (result.status === "fulfilled") setters[index](result.value);
        else { setters[index]([]); warnings.push(result.reason.message); }
      });
      setAvisos(warnings);
      setCarregando(false);
    }
    load();
    return () => { mounted = false; };
