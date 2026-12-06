
export default function Home() {
  return (
    <main style={{
      minHeight: "100vh",
      background: "#101827",
      color: "white",
      padding: "32px",
      fontFamily: "Arial, sans-serif"
    }}>
      <h1>ROMA WMS</h1>
      <h2>Roma Dublados</h2>
      <p>Sistema de Gestão de Almoxarifado</p>

      <hr />

      <h3>Painel de Controle</h3>
      <p>Estoque e movimentações</p>
      <p>Entradas e saídas de materiais</p>
      <p>Endereçamento do almoxarifado</p>
      <p>Relatórios e auditoria</p>

      <footer style={{ marginTop: "60px" }}>
        ROMA WMS — Versão inicial
      </footer>
    </main>
  );
}
