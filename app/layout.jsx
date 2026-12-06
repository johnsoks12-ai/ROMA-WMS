
export const metadata = {
  title: "ROMA WMS",
  description: "Sistema de Gestão de Almoxarifado - Roma Dublados"
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0 }}>
        {children}
      </body>
    </html>
  );
}
