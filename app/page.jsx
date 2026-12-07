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
        .roma-shell { position:relative; isolation:isolate; background:radial-gradient(ellipse at 80% 0%,rgba(0,135,255,.26),transparent 42%),radial-gradient(ellipse at 0% 70%,rgba(0,198,255,.1),transparent 50%),linear-gradient(155deg,#020711,#06152b 55%,#020813); }
        .roma-shell:before { content:""; position:fixed; inset:0; pointer-events:none; z-index:-1; opacity:.55; background-image:linear-gradient(rgba(22,135,220,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(22,135,220,.07) 1px,transparent 1px); background-size:42px 42px; mask-image:linear-gradient(to bottom,black,transparent 90%); }
        .roma-header { position:relative; overflow:hidden; padding:34px 20px 26px; margin:0 -16px 30px; border-bottom:1px solid #2ed9ff; background:radial-gradient(circle at 72% 22%,rgba(12,162,255,.35),transparent 37%),linear-gradient(115deg,#010713 0%,#092b50 49%,#020b18 100%); box-shadow:0 6px 38px rgba(0,174,255,.23),inset 0 -1px 18px rgba(0,198,255,.22); }
        .roma-header:before { content:""; position:absolute; inset:0; pointer-events:none; background:repeating-linear-gradient(125deg,transparent 0 90px,rgba(47,183,255,.08) 91px 93px),linear-gradient(90deg,transparent 45%,rgba(36,174,255,.06) 46%,transparent 47%); }
        .roma-header:after { content:""; position:absolute; width:300px; height:300px; border:1px solid rgba(72,203,255,.17); border-radius:50%; right:-115px; top:-125px; box-shadow:0 0 0 26px rgba(14,139,255,.035),0 0 0 70px rgba(14,139,255,.025),inset 0 0 50px rgba(0,160,255,.11); pointer-events:none; }
        .roma-header-inner { position:relative; z-index:1; max-width:1100px; margin:auto; display:flex; gap:18px; flex-wrap:wrap; align-items:center; justify-content:space-between; }
        .roma-brand { font-size:clamp(38px,8vw,66px); line-height:.88; font-weight:1000; font-style:italic; letter-spacing:1px; color:#f8fcff; text-shadow:0 2px 0 #7a91a8,0 5px 0 #203a56,0 0 32px rgba(130,218,255,.55); }
        .roma-brand-sub { font-size:clamp(15px,3vw,22px); font-weight:800; letter-spacing:5px; margin-top:11px; color:#d8edff; }
        .roma-headline { font-size:clamp(19px,4vw,32px); font-weight:900; font-style:italic; color:white; text-shadow:0 0 22px rgba(0,190,255,.65); }
        .roma-headline-sub { color:#9de6ff; font-size:14px; margin-top:7px; letter-spacing:.3px; }
        .roma-rule { width:100%; height:3px; margin-top:19px; background:linear-gradient(90deg,transparent,#00c8ff 18%,#e0ffff 50%,#00c8ff 82%,transparent); box-shadow:0 0 13px #00bfff,0 0 34px rgba(0,195,255,.5); }
        .roma-panel { position:relative; overflow:hidden; background:linear-gradient(145deg,rgba(10,35,69,.96),rgba(3,13,30,.97)); border:1px solid rgba(65,207,255,.48); border-radius:20px; padding:25px; box-shadow:0 18px 60px rgba(0,0,0,.38),0 0 35px rgba(0,161,255,.1),inset 0 1px 0 rgba(194,244,255,.16); backdrop-filter:blur(14px); }
        .roma-panel:before { content:""; position:absolute; height:3px; top:0; left:12%; right:12%; background:linear-gradient(90deg,transparent,#29d9ff,transparent); box-shadow:0 0 20px #00bfff; }
        .roma-shell h2 { color:#f8fcff; text-shadow:0 0 16px rgba(0,184,255,.4); letter-spacing:.2px; }
        .roma-shell input { box-shadow:inset 0 1px 5px rgba(0,0,0,.08); }
        .roma-shell input:focus { outline:2px solid #24d8ff; outline-offset:2px; box-shadow:0 0 22px rgba(0,185,255,.18); }
        .roma-shell button { transition:filter .15s ease,transform .15s ease,box-shadow .15s ease; }
        .roma-shell button:hover { filter:brightness(1.14); box-shadow:0 0 18px rgba(0,183,255,.25); }
        .roma-nav-button { box-shadow:inset 0 1px 0 rgba(255,255,255,.15),0 5px 16px rgba(0,0,0,.2); }
        .roma-shell article { position:relative; transition:border-color .2s ease,transform .2s ease; }
        .roma-shell article:hover { border-color:rgba(49,221,255,.65)!important; transform:translateY(-1px); }
        @media(max-width:600px){ .roma-header { padding:29px 16px 24px; } .roma-panel { padding:19px; } }
        @media(prefers-reduced-motion:reduce){ .roma-shell button,.roma-shell article { transition:none; } }
      `}</style>
      <header className="roma-header">
        <div className="roma-header-inner">
          <div aria-label="Roma Dublados"><div className="roma-brand">ROMA</div><div className="roma-brand-sub">DUBLADOS</div></div>
          <div><div className="roma-headline">ROMA WMS</div><div className="roma-headline-sub">CONTROLE INTELIGENTE · ALMOXARIFADO · ENDEREÇAMENTO</div></div>
          <div className="roma-rule" /><div style={{width:"100%",display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",fontSize:10,fontWeight:700,letterSpacing:2,color:"#7ddcff"}}><span>◈ ROMA DUBLADOS / WMS</span><span>● SISTEMA DE GESTÃO</span></div>
        </div>
      </header>
      <div style={{ maxWidth: 1000, margin: "0 auto" }}>


        {!authReady ? <p>Verificando acesso...</p> : !sessao ? (
          <section className="roma-panel" style={{ maxWidth: 420, margin: "35px auto" }}>
            <div style={{fontSize:11,letterSpacing:2.5,color:"#48d8ff",fontWeight:800}}>◈ TERMINAL DE ACESSO</div><h2>Acesso ao sistema</h2>
            <p>Entre com sua conta autorizada.</p>
            <form onSubmit={entrar} style={{ display: "grid", gap: 14 }}>
              <input style={fieldStyle} type="email" placeholder="E-mail" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
              <input style={fieldStyle} type="password" placeholder="Senha" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required />
              <button type="submit" disabled={carregando || !supabase} style={{ ...fieldStyle, background: "linear-gradient(100deg,#0868d8,#00b9ee)", color: "white", fontWeight: "bold", border:"1px solid #43d8ff", boxShadow:"0 0 22px rgba(0,169,255,.24)", cursor: "pointer" }}>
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
