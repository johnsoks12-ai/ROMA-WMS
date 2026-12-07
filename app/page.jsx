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
  const [saldos, setSaldos] = useState([]);
  const [recarregar, setRecarregar] = useState(0);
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
      setMateriais([]); setEnderecos([]); setVinculos([]); setSaldos([]); return;
    }
    let mounted = true;
    async function load() {
      setCarregando(true); setErro(""); setAvisos([]);
      const results = await Promise.allSettled([
        fetchAll("materiais", "id,codigo,descricao,variante", "codigo"),
        fetchAll("enderecos", "id,codigo,area,descricao,confirmado,ativo", "codigo"),
        fetchAll("vinculos_propostos", "codigo_material,codigo_endereco,situacao", "codigo_endereco"),
        fetchAll("saldos", "material_id,endereco_id,quantidade", "endereco_id"),
      ]);
      if (!mounted) return;
      const warnings = [];
      const setters = [setMateriais, setEnderecos, setVinculos, setSaldos];
      results.forEach((result, index) => {
        if (result.status === "fulfilled") setters[index](result.value);
        else { setters[index]([]); warnings.push(result.reason.message); }
      });
      setAvisos(warnings);
      setCarregando(false);
    }
    load();
    return () => { mounted = false; };
  }, [sessao?.user?.id, recarregar]);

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
  const saldosByEndereco = useMemo(() => {
    const map = new Map();
    for (const saldo of saldos) {
      const porMaterial = map.get(saldo.endereco_id) ?? new Map();
      porMaterial.set(saldo.material_id, (porMaterial.get(saldo.material_id) ?? 0) + Number(saldo.quantidade ?? 0));
      map.set(saldo.endereco_id, porMaterial);
    }
    return map;
  }, [saldos]);
  const materialById = useMemo(() => new Map(materiais.map(m => [m.id, m])), [materiais]);
  const formatQuantidade = (valor) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(valor);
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

        /* Interface de comando industrial - versão de alto impacto */
        .roma-shell { --cyan:#00e5ff; --ice:#c6faff; background:radial-gradient(ellipse at 80% 0%,#063d58 0%,transparent 43%),linear-gradient(150deg,#01040a,#04172b 53%,#01060c)!important; }
        .hud-topline { height:35px;margin:0 -16px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 24px;background:#010a13;border-bottom:1px solid rgba(0,232,255,.45);font:700 11px 'Rajdhani',sans-serif;letter-spacing:2px;color:#72dced; }
        .roma-header { padding:52px 22px 37px!important;background:radial-gradient(ellipse at 75% 20%,rgba(0,239,255,.24),transparent 44%),repeating-linear-gradient(90deg,transparent 0 69px,rgba(0,222,255,.035) 70px 71px),linear-gradient(120deg,#010811,#053451 50%,#010913)!important;border-bottom:2px solid #00e5ff; }
        .roma-header-inner { min-height:190px; }
        .roma-brand { font-size:clamp(74px,15vw,128px)!important;transform:skewX(-8deg);filter:drop-shadow(0 0 18px rgba(0,195,255,.4)); }
        .hud-overline { font-size:12px;font-weight:800;letter-spacing:3px;color:#67dff0;margin-bottom:7px; }
        .roma-headline { font-size:clamp(54px,10vw,95px)!important;line-height:1; }
        .roma-headline em { color:#5af3ff;font-style:normal;text-shadow:0 0 30px rgba(0,230,255,.75); }
        .hud-bars { display:flex;align-items:end;gap:5px;margin-top:18px;height:19px; }
        .hud-bars i { display:block;width:14px;height:6px;background:#00d9ff;box-shadow:0 0 12px #00cfff;transform:skew(-24deg); }
        .hud-bars i:nth-child(3n) { height:15px; }.hud-bars i:nth-child(4n) { opacity:.4; }
        .hud-rail { display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 -16px 25px;padding:10px 22px;background:linear-gradient(90deg,#021321,#07334b,#021321);border-bottom:1px solid rgba(0,220,255,.35);font-size:11px;font-weight:800;letter-spacing:2px;color:#7ceaff; }
        .roma-panel { border-radius:0 28px 0 28px!important;border:1px solid rgba(0,228,255,.72)!important;box-shadow:0 0 0 5px rgba(0,190,255,.045),0 22px 70px #000b,0 0 75px rgba(0,203,255,.17)!important; }
        .login-panel { padding:34px!important; }
        .hud-login-head { display:flex;align-items:center;gap:18px;padding-bottom:25px;border-bottom:1px solid rgba(78,224,255,.25);margin-bottom:25px; }
        .hud-login-head>div:last-child { display:grid;gap:3px; }.hud-login-head strong {font-size:18px;letter-spacing:1.2px;color:#e8ffff}.hud-login-head small,.hud-tiny {font-size:11px;letter-spacing:2px;color:#74cfe6;font-weight:800}
        .hud-emblem { flex:0 0 74px;height:74px;border:2px solid #18e4ff;display:grid;place-items:center;transform:rotate(45deg);box-shadow:0 0 24px #00d5ff77,inset 0 0 20px #00d5ff44; }
        .hud-emblem-core { transform:rotate(-45deg);font:900 40px 'Barlow Condensed',sans-serif;color:#fff;text-shadow:0 0 18px #00dcff; }
        .hud-divider {display:flex;align-items:center;justify-content:space-between;color:#60d8ec;letter-spacing:2px;font-size:11px;margin:20px 0;font-weight:800;}
        .login-panel input { background:#04182b!important;color:#f4fdff!important;border:1px solid #227a99!important;border-radius:3px!important;min-height:54px; }
        .login-panel input::placeholder { color:#a1c5d2; }
        .login-panel button[type=submit] { min-height:55px;border-radius:3px!important;text-transform:uppercase;letter-spacing:3px!important;background:linear-gradient(100deg,#0063aa,#00cce9)!important;box-shadow:0 0 25px #00c8ff55!important; }
        .hud-dashboard-banner { display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:190px;padding:26px 32px;margin:0 0 18px;background:linear-gradient(100deg,#051e35,#062e46 65%,#02121e);border:1px solid #187f9d;box-shadow:inset 0 0 35px #00bfff12,0 0 32px #00bfff13; }
        .hud-dashboard-banner>div:first-child { display:grid;gap:8px; }.hud-dashboard-banner small { color:#61f2d2;letter-spacing:2px;font-weight:800; }.hud-dashboard-banner strong { font:900 clamp(32px,6vw,57px) 'Barlow Condensed',sans-serif;letter-spacing:2px; }.hud-dashboard-banner span {color:#a1d7e8;}
        .hud-radar {flex:0 0 130px;width:130px;height:130px;border:2px solid #11ddf2;border-radius:50%;display:grid;place-items:center;box-shadow:0 0 0 12px #00e5ff10,inset 0 0 28px #00d5ff55,0 0 24px #00d5ff44;background:repeating-radial-gradient(circle,transparent 0 22px,#00cfff33 23px 24px);}
        .hud-radar-center {font:900 25px 'Barlow Condensed',sans-serif;letter-spacing:3px;color:#b6f9ff;text-shadow:0 0 14px #00dfff;}
        .hud-metrics {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:25px;}.hud-metrics>div {padding:18px;background:linear-gradient(145deg,#06233b,#03101e);border:1px solid #176d8d;border-left:3px solid #00e1ff;display:grid;gap:4px;}.hud-metrics small,.hud-metrics span {color:#81c8d9;font-size:11px;letter-spacing:1.3px;font-weight:800;}.hud-metrics strong {font:900 37px 'Barlow Condensed',sans-serif;color:#fff;text-shadow:0 0 15px #00bfff88;}
        .roma-shell article {border-radius:2px 18px 2px 18px!important;background:linear-gradient(125deg,#08233c,#04111f)!important;border:1px solid #155e7c!important;box-shadow:inset 0 1px 0 #4bc9ff22,0 8px 24px #0005;}
        .roma-nav-button { border-radius:3px!important;letter-spacing:2px!important; }
        @media(max-width:600px){.roma-header-inner {min-height:0;}.hud-rail {font-size:9px;letter-spacing:1px}.hud-overline {font-size:10px}.login-panel {padding:24px 18px!important}.hud-login-head {gap:14px}.hud-emblem {flex-basis:55px;height:55px}.hud-emblem-core {font-size:30px}.hud-login-head strong {font-size:15px}.hud-dashboard-banner {padding:18px;min-height:150px}.hud-radar {flex-basis:80px;width:80px;height:80px}.hud-metrics {gap:6px}.hud-metrics>div {padding:10px 7px}.hud-metrics small,.hud-metrics span {font-size:9px;letter-spacing:0}.hud-metrics strong {font-size:28px}}
      `}</style>
      <div className="hud-topline"><span>◉ ROMA // INDUSTRIAL INTELLIGENCE</span><span>WMS · V2.0</span></div>
      <header className="roma-header">
        <div className="roma-header-inner">
          <div aria-label="Roma Dublados"><div className="roma-brand">ROMA</div><div className="roma-brand-sub">DUBLADOS</div></div>
          <div className="hud-headline"><div className="hud-overline">SISTEMA DE GESTÃO INDUSTRIAL // 001</div><div className="roma-headline">ROMA <em>WMS</em></div><div className="roma-headline-sub">CONTROLE INTELIGENTE · ALMOXARIFADO · ENDEREÇAMENTO</div><div className="hud-bars"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div></div>
          <div className="roma-rule" /><div className="roma-status"><span>◈ ROMA DUBLADOS / CENTRO DE OPERAÇÕES</span><span><strong>●</strong> PAINEL OPERACIONAL · WMS</span></div>
        </div>
      </header>
      <div className="hud-rail"><span>◈ OPERATIONAL INTERFACE</span><span>SECURE NETWORK / ROMA DUBLADOS</span></div>
      <div className="roma-dashboard">


        {!authReady ? <p>Verificando acesso...</p> : !sessao ? (
          <section className="roma-panel login-panel" style={{ maxWidth: 510, margin: "35px auto" }}>
            <div className="hud-login-head"><div className="hud-emblem"><div className="hud-emblem-core">R</div></div><div><span className="hud-tiny">ROMA DUBLADOS</span><strong>IDENTIFICAÇÃO DE OPERADOR</strong><small>ACESSO CONTROLADO // WMS</small></div></div>
            <div className="roma-kicker">Terminal seguro / autenticação</div><h2>Acesso ao sistema</h2>
            <p>Entre com sua conta autorizada.</p><div className="hud-divider"><span>◈</span> CANAL CRIPTOGRAFADO <span>◈</span></div>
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
            <div className="hud-dashboard-banner"><div><small>● TERMINAL AUTENTICADO / OPERAÇÃO ATIVA</small><strong>CENTRO DE CONTROLE</strong><span>Gestão inteligente de materiais e localização física</span></div><div className="hud-radar"><div className="hud-radar-center">WMS</div></div></div>
            <div className="hud-metrics"><div><small>MATERIAIS CADASTRADOS</small><strong>{materiais.length}</strong><span>BASE DE DADOS</span></div><div><small>ENDEREÇOS MAPEADOS</small><strong>{enderecos.length}</strong><span>LOCALIZAÇÃO FÍSICA</span></div><div><small>VÍNCULOS CADASTRADOS</small><strong>{vinculos.length}</strong><span>CONFERÊNCIA INDIVIDUAL</span></div></div>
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
                <p style={{ color: "#cbd5e1", lineHeight: 1.5 }}>Mapeamento aprovado administrativamente. As quantidades abaixo são os saldos registrados em cada endereço físico no Supabase.</p>
                <button type="button" onClick={() => setRecarregar(n => n + 1)} disabled={carregando} style={{ padding: "10px 16px", marginBottom: 14, background: "#0868a8", border: "1px solid #3ce9ff", color: "white", cursor: "pointer" }}>Atualizar estoque</button>
                <input style={fieldStyle} aria-label="Pesquisar endereços" placeholder="Pesquisar endereço, área ou material" value={buscaEndereco} onChange={e => setBuscaEndereco(e.target.value)} />
                <p style={{ color: "#cbd5e1" }}>Resultados: {enderecosFiltrados.length}</p>
                {enderecosFiltrados.map(e => {
                  const links = vinculosByEndereco.get(e.codigo) ?? [];
                  const saldoLocal = saldosByEndereco.get(e.id) ?? new Map();
                  const materialIds = new Set([...saldoLocal.keys(), ...links.map(v => materialByCode.get(v.codigo_material)?.id).filter(Boolean)]);
                  const itens = [...materialIds].map(id => ({ material: materialById.get(id), id, quantidade: saldoLocal.get(id) ?? 0 })).sort((a,b) => (a.material?.descricao ?? "").localeCompare(b.material?.descricao ?? "", "pt-BR"));
                  return <article key={e.codigo} style={cardStyle}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                      <strong>{e.codigo}</strong>
                      <span style={{ color: e.confirmado ? "#86efac" : "#fcd34d", fontSize: 13 }}>
                        {e.confirmado ? "Endereço confirmado" : "Endereço pendente"}
                      </span>
                    </div>
                    <p style={{ margin: "12px 0 6px" }}>{e.descricao}</p>
                    <small style={{ color: "#cbd5e1" }}>Área: {e.area} · {e.ativo ? "Ativo" : "Inativo"}</small>
                    <div style={{ marginTop: 14, padding: 13, background: "rgba(0,188,255,.07)", border: "1px solid rgba(60,233,255,.35)" }}>
                      <strong style={{ color: "#8ef5ff" }}>ESTOQUE NESTE ENDEREÇO</strong>
                      {itens.length === 0 ? <p style={{ fontSize: 14, color: "#cbd5e1" }}>Sem saldo físico registrado ou vínculo identificado neste endereço.</p> :
                        itens.map(item => <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "9px 0", borderBottom: "1px solid rgba(100,190,220,.18)" }}>
                          <span>{item.material ? `${item.material.descricao}${item.material.variante ? ` — ${item.material.variante}` : ""}` : `Material ${item.id}`}</span>
                          <strong style={{ whiteSpace: "nowrap", color: item.quantidade > 0 ? "#86efac" : "#fcd34d" }}>{formatQuantidade(item.quantidade)}</strong>
                        </div>)}
                      <small style={{ color: "#a7cbd8" }}>A unidade de medida (ex.: metros) ainda precisa ser conferida no cadastro. Saldos do endereço virtual não são atribuídos automaticamente às gaiolas.</small>
                    </div>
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
