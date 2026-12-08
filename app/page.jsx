
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const PLANTA_ROMA = "/planta-roma.webp";
const PAGE_SIZE = 500;

const painel = {
  padding: 20,
  marginBottom: 14,
  background: "linear-gradient(135deg,#092d49,#03101f)",
  border: "1px solid #197b9e",
  borderRadius: 8,
};

const campo = {
  width: "100%",
  padding: 13,
  marginBottom: 12,
  borderRadius: 5,
  border: "1px solid #37b9e8",
  background: "#e5f5ff",
  color: "#10233e",
  fontSize: 16,
  boxSizing: "border-box",
};

const botao = {
  padding: "11px 16px",
  background: "#0878d7",
  color: "white",
  border: "1px solid #43d8ff",
  borderRadius: 5,
  cursor: "pointer",
  fontWeight: 700,
};

async function buscarTudo(tabela, colunas, ordem) {
  const resultado = [];

  for (let inicio = 0; ; inicio += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(tabela)
      .select(colunas)
      .order(ordem)
      .range(inicio, inicio + PAGE_SIZE - 1);

    if (error) throw new Error(`${tabela}: ${error.message}`);

    resultado.push(...(data ?? []));

    if (!data || data.length < PAGE_SIZE) {
      return resultado;
    }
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

  const [aba, setAba] = useState("materiais");
  const [busca, setBusca] = useState("");
  const [buscaEndereco, setBuscaEndereco] = useState("");
  const [plantaAmpliada, setPlantaAmpliada] = useState(false);
  const [atualizacao, setAtualizacao] = useState(0);

  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [avisos, setAvisos] = useState([]);
  const [diagnostico, setDiagnostico] = useState(null);

  useEffect(() => {
    if (!supabase) {
      setErro("Configuração do Supabase incompleta.");
      setAuthReady(true);
      return;
    }

    let ativo = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!ativo) return;
      if (error) setErro(error.message);
      setSessao(data?.session ?? null);
      setAuthReady(true);
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((_evento, proxima) => {
        if (ativo) setSessao(proxima);
      });

    return () => {
      ativo = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!sessao?.user?.id || !supabase) {
      setMateriais([]);
      setEnderecos([]);
      setVinculos([]);
      setSaldos([]);
      setDiagnostico(null);
      return;
    }

    let ativo = true;

    async function carregar() {
      setCarregando(true);
      setErro("");
      setAvisos([]);

      const resultados = await Promise.allSettled([
        buscarTudo(
          "materiais",
          "id,codigo,descricao,variante",
          "codigo"
        ),
        buscarTudo(
          "enderecos",
          "id,codigo,area,descricao,confirmado,ativo",
          "codigo"
        ),
        buscarTudo(
          "vinculos_propostos",
          "codigo_material,codigo_endereco,situacao",
          "codigo_endereco"
        ),
        buscarTudo(
          "saldos",
          "material_id,endereco_id,quantidade",
          "endereco_id"
        ),
      ]);

      if (!ativo) return;

      const setters = [
        setMateriais,
        setEnderecos,
        setVinculos,
        setSaldos,
      ];

      const alertas = [];

      resultados.forEach((resultado, indice) => {
        if (resultado.status === "fulfilled") {
          setters[indice](resultado.value);
        } else {
          setters[indice]([]);
          alertas.push(resultado.reason.message);
        }
      });

      setAvisos(alertas);
      const saldoResultado = resultados[3];
      const enderecoResultado = resultados[1];
      const saldoCarregado = saldoResultado.status === "fulfilled"
        ? saldoResultado.value : [];
      const enderecoCarregado = enderecoResultado.status === "fulfilled"
        ? enderecoResultado.value : [];
      const gaiola = enderecoCarregado.find(
        e => e.codigo === "A01-R01-INF-D-G02"
      );
      const linhasGaiola = gaiola
        ? saldoCarregado.filter(s => s.endereco_id === gaiola.id)
        : [];
      setDiagnostico({
        usuario: sessao.user.id,
        saldosLidos: saldoCarregado.length,
        enderecosLidos: enderecoCarregado.length,
        gaiolaEncontrada: Boolean(gaiola),
        linhasGaiola: linhasGaiola.length,
        saldoGaiola: linhasGaiola.reduce(
          (total, linha) => total + Number(linha.quantidade ?? 0), 0
        ),
        erroSaldos: saldoResultado.status === "rejected"
          ? saldoResultado.reason.message : null,
      });
      setCarregando(false);
    }

    carregar();

    return () => {
      ativo = false;
    };
  }, [sessao?.user?.id, atualizacao]);

  async function entrar(evento) {
    evento.preventDefault();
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

  const materiaisPorId = useMemo(
    () => new Map(materiais.map(m => [m.id, m])),
    [materiais]
  );

  const materiaisPorCodigo = useMemo(
    () => new Map(materiais.map(m => [m.codigo, m])),
    [materiais]
  );

  const enderecosPorCodigo = useMemo(
    () => new Map(enderecos.map(e => [e.codigo, e])),
    [enderecos]
  );

  const vinculosPorEndereco = useMemo(() => {
    const mapa = new Map();

    for (const vinculo of vinculos) {
      const lista = mapa.get(vinculo.codigo_endereco) ?? [];
      lista.push(vinculo);
      mapa.set(vinculo.codigo_endereco, lista);
    }

    return mapa;
  }, [vinculos]);

  const vinculosPorMaterial = useMemo(() => {
    const mapa = new Map();

    for (const vinculo of vinculos) {
      const lista = mapa.get(vinculo.codigo_material) ?? [];
      lista.push(vinculo);
      mapa.set(vinculo.codigo_material, lista);
    }

    return mapa;
  }, [vinculos]);

  const saldosPorEndereco = useMemo(() => {
    const mapa = new Map();

    for (const saldo of saldos) {
      const itens = mapa.get(saldo.endereco_id) ?? new Map();

      itens.set(
        saldo.material_id,
        (itens.get(saldo.material_id) ?? 0) +
          Number(saldo.quantidade ?? 0)
      );

      mapa.set(saldo.endereco_id, itens);
    }

    return mapa;
  }, [saldos]);

  const formatar = valor =>
    new Intl.NumberFormat("pt-BR", {
      maximumFractionDigits: 3,
    }).format(valor);

  const materiaisFiltrados = materiais.filter(m =>
    `${m.codigo ?? ""} ${m.descricao ?? ""} ${m.variante ?? ""}`
      .toLocaleLowerCase("pt-BR")
      .includes(busca.trim().toLocaleLowerCase("pt-BR"))
  );

  const enderecosFiltrados = enderecos.filter(e => {
    const associados =
      vinculosPorEndereco.get(e.codigo) ?? [];

    const nomesVinculados = associados
      .map(v => {
        const material = materiaisPorCodigo.get(v.codigo_material);
        return `${v.codigo_material} ${material?.descricao ?? ""} ${material?.variante ?? ""}`;
      })
      .join(" ");

    const nomesComSaldo = [...(saldosPorEndereco.get(e.id)?.keys() ?? [])]
      .map(id => {
        const material = materiaisPorId.get(id);
        return `${material?.codigo ?? ""} ${material?.descricao ?? ""} ${material?.variante ?? ""}`;
      })
      .join(" ");

    return `${e.codigo} ${e.area} ${e.descricao} ${nomesVinculados} ${nomesComSaldo}`
      .toLocaleLowerCase("pt-BR")
      .includes(
        buscaEndereco.trim().toLocaleLowerCase("pt-BR")
      );
  });

  return (
    <main className="roma-wms">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800;900&family=Rajdhani:wght@400;500;600;700&display=swap');

        .roma-wms {
          min-height: 100vh;
          padding: 0 16px 40px;
          color: #f2fbff;
          background:
            radial-gradient(ellipse at 80% 0%,#063d58,transparent 43%),
            linear-gradient(150deg,#01040a,#04172b 53%,#01060c);
          font-family: 'Rajdhani',Arial,sans-serif;
          font-size: 18px;
        }

        .roma-wms * {
          box-sizing: border-box;
        }

        .roma-wms h1,
        .roma-wms h2,
        .roma-wms h3 {
          font-family: 'Barlow Condensed',Arial,sans-serif;
          text-transform: uppercase;
        }

        .roma-wms h2 {
          font-size: 36px;
          margin: 12px 0;
        }

        .roma-wms button {
          font-family: 'Rajdhani',Arial,sans-serif;
          font-size: 17px;
        }

        .roma-topo {
          margin: 0 -16px 25px;
          padding: 12px 18px 35px;
          border-bottom: 2px solid #00e5ff;
          background:
            radial-gradient(circle at 75% 15%,#08749a66,transparent 45%),
            linear-gradient(120deg,#010811,#053451,#010913);
          box-shadow: 0 12px 45px #00bfff33;
        }

        .roma-faixa {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          font-size: 11px;
          letter-spacing: 1px;
          color: #80e8ff;
          border-bottom: 1px solid #1d6884;
          padding-bottom: 12px;
        }

        .roma-identidade {
          max-width: 1100px;
          margin: 30px auto 0;
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 25px;
        }

        .roma-logo {
          font: italic 900 clamp(76px,15vw,125px) 'Barlow Condensed',sans-serif;
          line-height: .8;
          text-shadow: 0 5px 0 #1c3c59,0 0 28px #00bfff88;
        }

        .roma-dublados {
          letter-spacing: 8px;
          font-weight: 700;
          margin-top: 17px;
        }

        .roma-titulo {
          font: 900 clamp(50px,10vw,90px) 'Barlow Condensed',sans-serif;
          line-height: 1;
        }

        .roma-titulo span {
          color: #5af3ff;
        }

        .roma-subtitulo {
          font-size: 13px;
          color: #9ceaff;
          letter-spacing: 1px;
          font-weight: 700;
        }

        .roma-conteudo {
          max-width: 1050px;
          margin: 0 auto;
        }

        .roma-cartao {
          padding: 20px;
          background: linear-gradient(135deg,#092d49,#03101f);
          border: 1px solid #197b9e;
          border-radius: 8px;
          margin-bottom: 14px;
        }

        .roma-cartao strong {
          color: #b9f5ff;
        }

        .roma-metricas {
          display: grid;
          grid-template-columns: repeat(3,minmax(0,1fr));
          gap: 10px;
          margin: 18px 0;
        }

        .roma-metrica {
          padding: 15px;
          background: #06233b;
          border: 1px solid #176d8d;
          border-left: 3px solid #00e1ff;
        }

        .roma-metrica small {
          display: block;
          color: #9bcbd9;
          font-size: 11px;
        }

        .roma-metrica strong {
          display: block;
          font: 900 36px 'Barlow Condensed',sans-serif;
        }

        .roma-abas {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin: 24px 0;
        }

        .roma-abas button {
          padding: 12px 16px;
          border: 1px solid #39a9e9;
          color: white;
          border-radius: 5px;
          cursor: pointer;
        }

        .roma-saldo {
          margin-top: 15px;
          padding: 14px;
          border: 1px solid #176d8d;
          background: #031a2c;
        }

        .roma-linha {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 10px 0;
          border-bottom: 1px solid #16415b;
        }

        @media(max-width:600px) {
          .roma-metricas {
            gap: 6px;
          }

          .roma-metrica {
            padding: 10px 7px;
          }

          .roma-metrica strong {
            font-size: 28px;
          }

          .roma-identidade {
            gap: 20px;
          }
        }
      `}</style>

      <header className="roma-topo">
        <div className="roma-faixa">
          <span>◉ ROMA // INDUSTRIAL INTELLIGENCE</span>
          <span>WMS · V2.0</span>
        </div>

        <div className="roma-identidade">
          <div>
            <div className="roma-logo">ROMA</div>
            <div className="roma-dublados">DUBLADOS</div>
          </div>

          <div>
            <div className="roma-titulo">
              ROMA <span>WMS</span>
            </div>

            <div className="roma-subtitulo">
              CONTROLE INTELIGENTE · ALMOXARIFADO · ENDEREÇAMENTO
            </div>
          </div>
        </div>
      </header>

      <div className="roma-conteudo">
        {!authReady ? (
          <p>Verificando acesso...</p>
        ) : !sessao ? (
          <section
            className="roma-cartao"
            style={{ maxWidth: 510, margin: "35px auto" }}
          >
            <h2>Acesso ao sistema</h2>
            <p>ROMA DUBLADOS · Identificação de operador</p>

            <form onSubmit={entrar}>
              <input
                style={campo}
                type="email"
                placeholder="E-mail"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />

              <input
                style={campo}
                type="password"
                placeholder="Senha"
                autoComplete="current-password"
                value={senha}
                onChange={e => setSenha(e.target.value)}
                required
              />

              <button
                style={{ ...botao, width: "100%" }}
                type="submit"
                disabled={carregando || !supabase}
              >
                {carregando ? "Aguarde..." : "Entrar"}
              </button>
            </form>
          </section>
        ) : (
          <section>
            <div className="roma-cartao">
              <small>● TERMINAL AUTENTICADO</small>
              <h2>Centro de Controle</h2>
              <p>
                Gestão inteligente de materiais e localização física
              </p>
            </div>

            <div className="roma-metricas">
              <div className="roma-metrica">
                <small>MATERIAIS CADASTRADOS</small>
                <strong>{materiais.length}</strong>
              </div>

              <div className="roma-metrica">
                <small>ENDEREÇOS MAPEADOS</small>
                <strong>{enderecos.length}</strong>
              </div>

              <div className="roma-metrica">
                <small>VÍNCULOS CADASTRADOS</small>
                <strong>{vinculos.length}</strong>
              </div>
            </div>

            <p style={{ overflowWrap: "anywhere" }}>
              Conectado: {sessao.user.email}
            </p>

            <button type="button" style={botao} onClick={sair}>
              Sair
            </button>

            <nav className="roma-abas">
              {[
                ["materiais", "Materiais"],
                ["enderecos", "Endereçamento"],
                ["planta", "Planta do Almoxarifado"],
              ].map(([id, nome]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAba(id)}
                  aria-pressed={aba === id}
                  style={{
                    background:
                      aba === id ? "#0878d7" : "#143052",
                  }}
                >
                  {nome}
                </button>
              ))}
            </nav>

            {aba === "materiais" && (
              <section>
                <h2>Cadastro de Materiais</h2>

                <p>Total carregado: {materiais.length}</p>

                <input
                  style={campo}
                  placeholder="Pesquisar código ou material"
                  aria-label="Pesquisar materiais"
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                />

                <p>Resultados: {materiaisFiltrados.length}</p>

                {materiaisFiltrados.map(m => {
                  const links =
                    vinculosPorMaterial.get(m.codigo) ?? [];

                  return (
                    <article
                      key={m.id}
                      className="roma-cartao"
                    >
                      <strong>{m.codigo}</strong>
                      <p>{m.descricao}</p>

                      {m.variante && (
                        <small>{m.variante}</small>
                      )}

                      {links.map((v, indice) => (
                        <p
                          key={`${v.codigo_endereco}-${indice}`}
                          style={{ fontSize: 14 }}
                        >
                          Endereço: {v.codigo_endereco}
                          {" — "}
                          {enderecosPorCodigo.get(
                            v.codigo_endereco
                          )?.descricao ?? "Sem descrição"}
                          {" — "}
                          {v.situacao}
                        </p>
                      ))}
                    </article>
                  );
                })}
              </section>
            )}

            {aba === "enderecos" && (
              <section>
                <h2>Mapa de Endereçamento</h2>

                <p>
                  Endereços cadastrados: {enderecos.length}
                </p>

                <p>
                  Endereços confirmados:{" "}
                  {
                    enderecos.filter(
                      e => e.confirmado === true
                    ).length
                  }
                </p>

                <button
                  type="button"
                  style={{ ...botao, marginBottom: 15 }}
                  disabled={carregando}
                  onClick={() =>
                    setAtualizacao(n => n + 1)
                  }
                >
                  {carregando
                    ? "Atualizando..."
                    : "Atualizar estoque"}
                </button>

                <input
                  style={campo}
                  placeholder="Pesquisar endereço, área ou material"
                  aria-label="Pesquisar endereços"
                  value={buscaEndereco}
                  onChange={e =>
                    setBuscaEndereco(e.target.value)
                  }
                />

                <p>
                  Resultados: {enderecosFiltrados.length}
                </p>

                {diagnostico && (
                  <div className="roma-cartao" style={{ borderColor: "#48d5ef" }}>
                    <strong>DIAGNÓSTICO DE LEITURA DO ESTOQUE</strong>
                    <p>Registros de saldos recebidos pelo site: {diagnostico.saldosLidos}</p>
                    <p>Endereços recebidos: {diagnostico.enderecosLidos}</p>
                    <p>Gaiola 02 encontrada: {diagnostico.gaiolaEncontrada ? "Sim" : "Não"}</p>
                    <p>Registros de saldo na gaiola 02: {diagnostico.linhasGaiola}</p>
                    <p>Quantidade na gaiola 02: {formatar(diagnostico.saldoGaiola)}</p>
                    {diagnostico.erroSaldos && (
                      <p role="alert" style={{ color: "#fca5a5" }}>
                        Erro na leitura de saldos: {diagnostico.erroSaldos}
                      </p>
                    )}
                    {diagnostico.saldosLidos === 0 && !diagnostico.erroSaldos && (
                      <p style={{ color: "#fcd34d" }}>
                        A consulta não retornou saldos para esta sessão. Verificar permissões e usuário autenticado.
                      </p>
                    )}
                  </div>
                )}

                {enderecosFiltrados.map(e => {
                  const links =
                    vinculosPorEndereco.get(e.codigo) ?? [];

                  const saldoLocal =
                    saldosPorEndereco.get(e.id) ??
                    new Map();

                  const ids = new Set([
                    ...saldoLocal.keys(),
                    ...links
                      .map(
                        v =>
                          materiaisPorCodigo.get(
                            v.codigo_material
                          )?.id
                      )
                      .filter(Boolean),
                  ]);

                  const itens = [...ids].map(id => ({
                    id,
                    material: materiaisPorId.get(id),
                    quantidade: saldoLocal.get(id) ?? 0,
                  }));

                  const materiaisComSaldo = itens.filter(item => item.quantidade > 0).length;
                  const materiaisVinculados = ids.size;

                  return (
                    <article
                      key={e.codigo}
                      className="roma-cartao"
                    >
                      <strong>{e.codigo}</strong>

                      <p>{e.descricao}</p>

                      <small>
                        Área: {e.area}
                        {" · "}
                        {e.ativo ? "Ativo" : "Inativo"}
                        {" · "}
                        {e.confirmado
                          ? "Confirmado"
                          : "Pendente"}
                      </small>

                      <div className="roma-saldo">
                        <strong>
                          ESTOQUE NESTE ENDEREÇO
                        </strong>

                        {itens.length === 0 ? (
                          <p style={{ fontSize: 14 }}>
                            Nenhum saldo físico ou vínculo
                            identificado neste endereço.
                          </p>
                        ) : (
                          itens.map(item => (
                            <div
                              key={item.id}
                              className="roma-linha"
                            >
                              <span>
                                {item.material?.descricao ??
                                  `Material ${item.id}`}
                                {item.material?.variante
                                  ? ` — ${item.material.variante}`
                                  : ""}
                              </span>

                              <strong
                                style={{
                                  color:
                                    item.quantidade > 0
                                      ? "#86efac"
                                      : "#fcd34d",
                                }}
                              >
                                {formatar(item.quantidade)}
                              </strong>
                            </div>
                          ))
                        )}

                        <p style={{ fontSize: 13 }}>
                          Quantidades consultadas na tabela
                          saldos do Supabase.
                        </p>
                      </div>

                      <div style={{ marginTop: 16 }}>
                        <strong>
                          Materiais vinculados: {materiaisVinculados}
                        </strong>

                        <p style={{ fontSize: 14, marginTop: 8 }}>
                          Com saldo neste endereço: {materiaisComSaldo} · Vínculos cadastrados: {links.length}
                        </p>

                        {links.map((v, indice) => (
                          <p
                            key={`${v.codigo_material}-${indice}`}
                            style={{ fontSize: 14 }}
                          >
                            {v.codigo_material}
                            {" — "}
                            {materiaisPorCodigo.get(
                              v.codigo_material
                            )?.descricao ??
                              "Material não encontrado"}
                            {" — "}
                            {v.situacao}
                          </p>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </section>
            )}

            {aba === "planta" && (
              <section>
                <h2>Planta do Almoxarifado</h2>

                <p>
                  Planta de endereçamento físico da
                  Roma Dublados.
                </p>

                <div className="roma-cartao">
                  <p>
                    A01 — Corredor dos Uruguais
                  </p>
                  <p>
                    A02 — Mezanino
                  </p>
                  <p>
                    A03 — Pós-mezanino
                  </p>
                  <p>
                    A04 — Espumas, malhas, colas e jumbos
                  </p>
                </div>

                <button
                  type="button"
                  style={{
                    ...botao,
                    marginBottom: 15,
                  }}
                  onClick={() =>
                    setPlantaAmpliada(v => !v)
                  }
                >
                  {plantaAmpliada
                    ? "Ajustar à tela"
                    : "Ampliar planta"}
                </button>

                <div
                  style={{
                    overflowX: "auto",
                    padding: 5,
                    background: "#020a14",
                    border: "1px solid #3ce9ff",
                  }}
                >
                  <img
                    src={PLANTA_ROMA}
                    alt="Planta de endereçamento Roma WMS"
                    style={{
                      display: "block",
                      width: plantaAmpliada
                        ? "1536px"
                        : "100%",
                      maxWidth: plantaAmpliada
                        ? "none"
                        : "100%",
                      height: "auto",
                    }}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 9,
                    marginTop: 18,
                  }}
                >
                  {[
                    ["A01", "Corredor dos Uruguais"],
                    ["A02", "Mezanino"],
                    ["A03", "Pós-mezanino"],
                    ["A04", "Espumas e Jumbos"],
                  ].map(([area, nome]) => (
                    <button
                      key={area}
                      type="button"
                      style={botao}
                      onClick={() => {
                        setBuscaEndereco(area);
                        setAba("enderecos");
                      }}
                    >
                      {area} · {nome}
                    </button>
                  ))}
                </div>

                <p style={{ fontSize: 14 }}>
                  A planta representa os setores físicos.
                  Os saldos reais aparecem na aba
                  Endereçamento e dependem dos registros
                  existentes no Supabase.
                </p>
              </section>
            )}
          </section>
        )}

        {carregando && (
          <p role="status">Carregando...</p>
        )}

        {erro && (
          <p role="alert" style={{ color: "#fca5a5" }}>
            Erro: {erro}
          </p>
        )}

        {avisos.map((aviso, indice) => (
          <p
            key={indice}
            role="alert"
            style={{ color: "#fca5a5" }}
          >
            Não foi possível carregar: {aviso}
          </p>
        ))}
      </div>
    </main>
  );
}
