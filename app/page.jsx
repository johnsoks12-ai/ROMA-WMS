"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;
const PAGE_SIZE = 500;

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
        @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800;900&family=Rajdhani:wght@400;500;600;700&display=swap');
        .roma-shell { --cyan:#3ce9ff; --ice:#b6f8ff; --deep:#030b15; position:relative; isolation:isolate; background: radial-gradient(ellipse at 85% 0%,rgba(0,156,255,.18),transparent 38%),radial-gradient(ellipse at 0% 75%,rgba(0,94,182,.16),transparent 42%),linear-gradient(160deg,#020710,#071526 55%,#02070f); font-family:'Rajdhani',Arial,sans-serif!important; font-size:18px; }
        .roma-shell:before { content:''; position:fixed; inset:0; pointer-events:none; z-index:-1; opacity:.5; background-image:linear-gradient(rgba(41,167,225,.09) 1px,transparent 1px),linear-gradient(90deg,rgba(41,167,225,.09) 1px,transparent 1px); background-size:42px 42px; mask-image:linear-gradient(to bottom,black,transparent 95%); }
        .roma-shell:after { content:''; position:fixed; inset:0; z-index:-1; pointer-events:none; background:repeating-linear-gradient(110deg,transparent 0 150px,rgba(0,188,255,.025) 151px 152px); }
        .roma-header { position:relative; overflow:hidden; padding:35px 22px 22px; margin:0 -16px 32px; border-bottom:1px solid #3ce9ff; background:radial-gradient(circle at 78% 12%,rgba(0,200,255,.22),transparent 35%),linear-gradient(115deg,#020912,#092947 50%,#020b17); box-shadow:0 12px 60px rgba(0,168,255,.23),inset 0 -1px 22px rgba(0,220,255,.2); }
        .roma-header:before { content:''; position:absolute; inset:0; pointer-events:none; background:repeating-linear-gradient(135deg,transparent 0 95px,rgba(47,183,255,.07) 96px 98px); }
        .roma-header:after { content:''; position:absolute; width:400px;height:400px;border:1px solid rgba(72,203,255,.22);border-radius:50%;right:-160px;top:-180px;box-shadow:0 0 0 38px rgba(14,139,255,.045),0 0 0 95px rgba(14,139,255,.025),inset 0 0 70px rgba(0,160,255,.13);pointer-events:none; }
        .roma-header-inner { position:relative;z-index:1;max-width:1150px;margin:auto;display:flex;gap:18px;flex-wrap:wrap;align-items:center;justify-content:space-between; }
        .roma-brand { font-family:'Barlow Condensed',Impact,sans-serif;font-size:clamp(58px,12vw,94px);line-height:.8;font-weight:900;font-style:italic;letter-spacing:2px;color:#f9fcff;text-shadow:0 3px 0 #6c849c,0 7px 0 #1c3c59,0 0 36px rgba(110,221,255,.5); }
        .roma-brand-sub { font-family:'Rajdhani',Arial,sans-serif;font-size:clamp(16px,3.5vw,24px);font-weight:700;letter-spacing:8px;margin-top:17px;color:#d5eaff; }
        .roma-headline { font-family:'Barlow Condensed',Impact,sans-serif;font-size:clamp(34px,7vw,57px);font-weight:900;letter-spacing:2px;color:#fff;text-shadow:0 0 25px rgba(0,190,255,.7); }
        .roma-headline-sub { color:#8feaff;font-size:clamp(11px,2.3vw,15px);margin-top:4px;letter-spacing:1.6px;font-weight:700; }
        .roma-rule { width:100%;height:3px;margin-top:23px;background:linear-gradient(90deg,transparent,#00d4ff 18%,#efffff 50%,#00d4ff 82%,transparent);box-shadow:0 0 15px #00bfff,0 0 36px rgba(0,195,255,.6); }
        .roma-status { width:100%;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:12px;font-weight:700;letter-spacing:2px;color:#80ddf7; }
        .roma-status strong { color:#9dffdb;font-weight:700; }
        .roma-panel { position:relative;overflow:hidden;background:linear-gradient(145deg,rgba(8,32,61,.96),rgba(2,11,24,.98));border:1px solid rgba(65,207,255,.52);border-radius:4px 22px 4px 22px;padding:28px;box-shadow:0 18px 60px rgba(0,0,0,.5),0 0 42px rgba(0,161,255,.12),inset 0 1px 0 rgba(194,244,255,.17);backdrop-filter:blur(14px); }
        .roma-panel:before { content:'';position:absolute;height:3px;top:0;left:0;right:25%;background:linear-gradient(90deg,#16dfff,#baffff,transparent);box-shadow:0 0 23px #00bfff; }
        .roma-panel:after { content:'';position:absolute;width:24px;height:24px;right:0;bottom:0;border-right:2px solid #35dfff;border-bottom:2px solid #35dfff;pointer-events:none; }
        .roma-shell h2 { font-family:'Barlow Condensed',Impact,sans-serif;font-size:clamp(30px,5vw,40px);text-transform:uppercase;letter-spacing:1.4px;color:#f8fcff;text-shadow:0 0 18px rgba(0,184,255,.35); }
        .roma-shell input { font-family:'Rajdhani',Arial,sans-serif!important;font-weight:600;box-shadow:inset 0 1px 5px rgba(0,0,0,.1); }
        .roma-shell input:focus { outline:2px solid #24d8ff;outline-offset:2px;box-shadow:0 0 24px rgba(0,185,255,.2); }
        .roma-shell button { font-family:'Rajdhani',Arial,sans-serif;font-size:17px;font-weight:700;letter-spacing:.6px;transition:filter .15s ease,transform .15s ease,box-shadow .15s ease; }
        .roma-shell button:hover { filter:brightness(1.14);box-shadow:0 0 20px rgba(0,183,255,.3); }
        .roma-nav-button { box-shadow:inset 0 1px 0 rgba(255,255,255,.15),0 5px 16px rgba(0,0,0,.3);text-transform:uppercase; }
        .roma-shell article { position:relative;transition:border-color .2s ease,transform .2s ease;backdrop-filter:blur(8px); }
        .roma-shell article:before { content:'';position:absolute;top:0;left:0;width:3px;height:100%;background:linear-gradient(#38edff,transparent);border-radius:4px; }
        .roma-shell article:hover { border-color:rgba(49,221,255,.75)!important;transform:translateY(-1px); }
        .roma-shell article strong { color:#b9f5ff;letter-spacing:.8px; }
        .roma-kicker { display:flex;align-items:center;gap:10px;color:#68e9ff;font-size:13px;letter-spacing:3px;font-weight:800;text-transform:uppercase; }
        .roma-kicker:before { content:'';display:block;width:25px;height:2px;background:#31dcff;box-shadow:0 0 12px #31dcff; }
        .roma-dashboard { max-width:1050px;margin:0 auto; }
        @media(max-width:600px){ .roma-header { padding:31px 18px 22px; }.roma-panel { padding:22px 18px; }.roma-status { font-size:10px;letter-spacing:1.3px; }.roma-brand-sub { letter-spacing:6px; } }
        @media(prefers-reduced-motion:reduce){ .roma-shell button,.roma-shell article { transition:none; } }
      `}</style>
      <header className="roma-header">
        <div className="roma-header-inner">
          <div aria-label="Roma Dublados"><div className="roma-brand">ROMA</div><div className="roma-brand-sub">DUBLADOS</div></div>
          <div><div className="roma-headline">ROMA WMS</div><div className="roma-headline-sub">CONTROLE INTELIGENTE · ALMOXARIFADO · ENDEREÇAMENTO</div></div>
          <div className="roma-rule" /><div className="roma-status"><span>◈ ROMA DUBLADOS / CENTRO DE OPERAÇÕES</span><span><strong>●</strong> PAINEL OPERACIONAL · WMS</span></div>
        </div>
      </header>
      <div className="roma-dashboard">


        {!authReady ? <p>Verificando acesso...</p> : !sessao ? (
          <section className="roma-panel" style={{ maxWidth: 420, margin: "35px auto" }}>
            <div className="roma-kicker">Terminal seguro / autenticação</div><h2>Acesso ao sistema</h2>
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
                <div className="roma-kicker">Módulo 01 / inventário</div><h2>Cadastro de materiais</h2>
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
                <div className="roma-kicker">Módulo 02 / localização</div><h2>Mapa de endereçamento</h2>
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
