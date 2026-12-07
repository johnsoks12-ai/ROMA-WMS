"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;
const PAGE_SIZE = 500;

const fieldStyle = {
  width: "100%", padding: 13, borderRadius: 9, border: "1px solid #3272a9",
  fontSize: 16, boxSizing: "border-box", background: "#eaf5ff", color: "#10233e",
};
const cardStyle = { padding: 18, background: "linear-gradient(145deg, rgba(17,46,81,.96), rgba(8,27,53,.96))", border: "1px solid rgba(64,185,255,.28)", boxShadow: "0 8px 24px rgba(0,0,0,.2)", borderRadius: 14, marginBottom: 12 };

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
  const [busca, setBusca] = useState("");
  const [buscaEndereco, setBuscaEndereco] = useState("");
  const [aba, setAba] = useState("materiais");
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
      setMateriais([]); setEnderecos([]); setVinculos([]); return;
    }
    let mounted = true;
    async function load() {
      setCarregando(true); setErro(""); setAvisos([]);
      const results = await Promise.allSettled([
        fetchAll("materiais", "id,codigo,descricao,variante", "codigo"),
        fetchAll("enderecos", "codigo,area,descricao,confirmado,ativo", "codigo"),
        fetchAll("vinculos_propostos", "codigo_material,codigo_endereco,situacao", "codigo_endereco"),
      ]);
      if (!mounted) return;
      const warnings = [];
      const setters = [setMateriais, setEnderecos, setVinculos];
      results.forEach((result, index) => {
        if (result.status === "fulfilled") setters[index](result.value);
        else { setters[index]([]); warnings.push(result.reason.message); }
      });
      setAvisos(warnings);
      setCarregando(false);
    }
    load();
    return () => { mounted = false; };
  }, [sessao?.user?.id]);

  async function entrar(event) {
    event.preventDefault();
    if (!supabase) return;
    setErro(""); setCarregando(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(), password: senha,
    });
    if (error) setErro(error.message);
    setSenha(""); setCarregando(false);
  }

  async function sair() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setErro(error.message);
  }

  const materialByCode = useMemo(() => new Map(materiais.map(m => [m.codigo, m])), [materiais]);
  const vinculosByEndereco = useMemo(() => {
    const map = new Map();
    for (const v of vinculos) {
      const existing = map.get(v.codigo_endereco) ?? [];
      existing.push(v);
      map.set(v.codigo_endereco, existing);
    }
    return map;
  }, [vinculos]);
  const enderecosByCode = useMemo(() => new Map(enderecos.map(e => [e.codigo, e])), [enderecos]);
  const linksByMaterial = useMemo(() => {
    const map = new Map();
    for (const v of vinculos) {
      const existing = map.get(v.codigo_material) ?? [];
      existing.push(v);
      map.set(v.codigo_material, existing);
    }
    return map;
  }, [vinculos]);

  const materiaisFiltrados = useMemo(() => materiais.filter(m =>
    `${m.codigo ?? ""} ${m.descricao ?? ""} ${m.variante ?? ""}`
      .toLocaleLowerCase("pt-BR").includes(busca.trim().toLocaleLowerCase("pt-BR"))
  ), [materiais, busca]);

  const enderecosFiltrados = useMemo(() => enderecos.filter(e => {
    const associados = vinculosByEndereco.get(e.codigo) ?? [];
    const textos = associados.map(v => `${v.codigo_material} ${materialByCode.get(v.codigo_material)?.descricao ?? ""}`).join(" ");
    return `${e.codigo ?? ""} ${e.area ?? ""} ${e.descricao ?? ""} ${textos}`
      .toLocaleLowerCase("pt-BR").includes(buscaEndereco.trim().toLocaleLowerCase("pt-BR"));
  }), [enderecos, buscaEndereco, vinculosByEndereco, materialByCode]);

  return (
    <main className="roma-shell" style={{ minHeight: "100vh", color: "white", padding: "0 16px 40px", fontFamily: "Arial, sans-serif" }}>
      <style>{`
        .roma-shell { background: radial-gradient(ellipse at 55% -10%, rgba(0,156,255,.25), transparent 48%), repeating-linear-gradient(125deg, transparent 0 48px, rgba(30,115,190,.045) 49px 50px), linear-gradient(145deg,#031021,#071c36 54%,#020a17); }
        .roma-header { position:relative; overflow:hidden; padding:25px 20px 22px; margin:0 -16px 24px; border-bottom:2px solid #08baff; background:linear-gradient(115deg,#020a15 0%,#092e57 48%,#03101f 100%); box-shadow:0 5px 28px rgba(0,167,255,.3), inset 0 -1px 12px rgba(0,180,255,.2); }
        .roma-header:before { content:""; position:absolute; inset:0; pointer-events:none; background:repeating-linear-gradient(130deg,transparent 0 75px,rgba(51,175,255,.08) 76px 78px); }
        .roma-header-inner { position:relative; max-width:1000px; margin:auto; display:flex; gap:18px; flex-wrap:wrap; align-items:center; justify-content:space-between; }
        .roma-brand { font-size:clamp(31px,7vw,55px); line-height:.92; font-weight:1000; font-style:italic; letter-spacing:1px; color:#f7fbff; text-shadow:0 2px 1px #64768d,0 4px 0 #233c58,0 0 22px rgba(126,213,255,.55); }
        .roma-brand-sub { font-size:clamp(15px,3vw,23px); font-weight:700; letter-spacing:4px; margin-top:7px; color:#d9eaff; }
        .roma-headline { font-size:clamp(18px,4vw,29px); font-weight:800; font-style:italic; color:white; text-shadow:0 0 16px rgba(0,190,255,.5); }
        .roma-headline-sub { color:#99dfff; font-size:14px; margin-top:6px; }
        .roma-rule { width:100%; height:3px; margin-top:14px; background:linear-gradient(90deg,transparent,#00bfff,#c5f8ff,#00bfff,transparent); box-shadow:0 0 13px #00bfff; }
        .roma-panel { background:linear-gradient(150deg,rgba(9,37,72,.95),rgba(5,20,41,.95)); border:1px solid rgba(43,175,255,.32); border-radius:17px; padding:20px; box-shadow:0 12px 34px rgba(0,0,0,.24); }
        .roma-shell h2 { color:#f6fbff; text-shadow:0 0 13px rgba(0,159,255,.25); }
        .roma-shell input:focus { outline:2px solid #25bfff; outline-offset:2px; }
        .roma-shell button { transition:filter .15s ease, transform .15s ease; }
        .roma-shell button:hover { filter:brightness(1.13); }
        .roma-nav-button { box-shadow:inset 0 1px 0 rgba(255,255,255,.12); }
        @media(max-width:600px){ .roma-header { padding:23px 16px 20px; } .roma-panel { padding:15px; } }
      `}</style>
      <header className="roma-header">
        <div className="roma-header-inner">
          <div aria-label="Roma Dublados"><div className="roma-brand">ROMA</div><div className="roma-brand-sub">DUBLADOS</div></div>
          <div><div className="roma-headline">ROMA WMS</div><div className="roma-headline-sub">Gestão de Almoxarifado · Endereçamento</div></div>
          <div className="roma-rule" />
        </div>
      </header>
      <div style={{ maxWidth: 1000, margin: "0 auto" }}>


        {!authReady ? <p>Verificando acesso...</p> : !sessao ? (
          <section className="roma-panel" style={{ maxWidth: 420, margin: "35px auto" }}>
            <h2>Acesso ao sistema</h2>
            <p>Entre com sua conta autorizada.</p>
            <form onSubmit={entrar} style={{ display: "grid", gap: 14 }}>
              <input style={fieldStyle} type="email" placeholder="E-mail" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
              <input style={fieldStyle} type="password" placeholder="Senha" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required />
              <button type="submit" disabled={carregando || !supabase} style={{ ...fieldStyle, background: "#2563eb", color: "white", fontWeight: "bold", cursor: "pointer" }}>
                {carregando ? "Aguarde..." : "Entrar"}
              </button>
            </form>
          </section>
        ) : (
          <section>
            <p style={{ overflowWrap: "anywhere" }}>Conectado: {sessao.user.email}</p>
            <button onClick={sair} style={{ padding: "10px 16px", borderRadius: 8, cursor: "pointer" }}>Sair</button>

            <nav aria-label="Seções do almoxarifado" style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "25px 0" }}>
              {[["materiais", "Materiais"], ["enderecos", "Endereçamento"]].map(([id, label]) => (
                <button className="roma-nav-button" key={id} type="button" onClick={() => setAba(id)} aria-pressed={aba === id}
                  style={{ padding: "12px 18px", borderRadius: 9, border: "1px solid #39a9e9", background: aba === id ? "linear-gradient(110deg,#0878d7,#00a8ec)" : "#143052", color: "white", fontSize: 15, fontWeight: "bold", cursor: "pointer" }}>
                  {label}
                </button>
              ))}
            </nav>

            {aba === "materiais" ? (
              <section>
                <h2>Cadastro de materiais</h2>
                <p>Total carregado: {materiais.length}</p>
                <input style={fieldStyle} aria-label="Pesquisar materiais" placeholder="Pesquisar código ou material" value={busca} onChange={e => setBusca(e.target.value)} />
                <p style={{ color: "#cbd5e1" }}>Resultados: {materiaisFiltrados.length}</p>
                {materiaisFiltrados.map(m => {
                  const links = linksByMaterial.get(m.codigo) ?? [];
                  return <article key={m.id} style={cardStyle}>
                    <strong>{m.codigo}</strong>
                    <p style={{ margin: "12px 0" }}>{m.descricao}</p>
                    {m.variante && <small>{m.variante}</small>}
                    {links.length > 0 && <div style={{ marginTop: 12, fontSize: 13, color: "#cbd5e1" }}>
                      {links.map((v, i) => <div key={`${v.codigo_endereco}-${i}`}>
                        Endereço vinculado: {v.codigo_endereco} ({enderecosByCode.get(v.codigo_endereco)?.descricao ?? "descrição indisponível"}) — {v.situacao === "confirmado" ? "Confirmado" : v.situacao === "pendente_conferencia" ? "Pendente de conferência" : v.situacao}
                      </div>)}
                    </div>}
                  </article>;
                })}
              </section>
            ) : (
              <section>
                <h2>Mapa de endereçamento</h2>
                <p>Endereços cadastrados: <strong>{enderecos.length}</strong> · Confirmados: <strong>{enderecos.filter(e => e.confirmado === true).length}</strong> · Vínculos confirmados: <strong>{vinculos.filter(v => v.situacao === "confirmado").length}</strong></p>
                <p style={{ color: "#cbd5e1", lineHeight: 1.5 }}>Mapeamento aprovado administrativamente. A conferência das quantidades em estoque é realizada separadamente.</p>
                <input style={fieldStyle} aria-label="Pesquisar endereços" placeholder="Pesquisar endereço, área ou material" value={buscaEndereco} onChange={e => setBuscaEndereco(e.target.value)} />
                <p style={{ color: "#cbd5e1" }}>Resultados: {enderecosFiltrados.length}</p>
                {enderecosFiltrados.map(e => {
                  const links = vinculosByEndereco.get(e.codigo) ?? [];
                  return <article key={e.codigo} style={cardStyle}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                      <strong>{e.codigo}</strong>
                      <span style={{ color: e.confirmado ? "#86efac" : "#fcd34d", fontSize: 13 }}>
                        {e.confirmado ? "Endereço confirmado" : "Endereço pendente"}
                      </span>
                    </div>
                    <p style={{ margin: "12px 0 6px" }}>{e.descricao}</p>
                    <small style={{ color: "#cbd5e1" }}>Área: {e.area} · {e.ativo ? "Ativo" : "Inativo"}</small>
                    <div style={{ marginTop: 12, borderTop: "1px solid #475569", paddingTop: 10 }}>
                      <strong style={{ fontSize: 14 }}>Materiais vinculados: {links.length}</strong>
                      {links.length === 0 ? <p style={{ fontSize: 13, color: "#cbd5e1" }}>Nenhum material vinculado cadastrado.</p> :
                        links.map((v, i) => <p key={`${v.codigo_material}-${i}`} style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 8 }}>
                          {v.codigo_material} — {materialByCode.get(v.codigo_material)?.descricao ?? "Material não encontrado"}<br />
                          <span style={{ color: v.situacao === "confirmado" ? "#86efac" : "#fcd34d", fontSize: 12 }}>{v.situacao === "confirmado" ? "Confirmado" : v.situacao === "pendente_conferencia" ? "Pendente de conferência" : v.situacao}</span>
                        </p>)}
                    </div>
                  </article>;
                })}
              </section>
            )}
          </section>
        )}
        {carregando && <p role="status">Carregando...</p>}
        {erro && <p role="alert" style={{ color: "#fca5a5" }}>Erro: {erro}</p>}
        {avisos.map((aviso, i) => <p key={i} role="alert" style={{ color: "#fca5a5" }}>Não foi possível carregar {aviso}</p>)}
      </div>
    </main>
  );
}
