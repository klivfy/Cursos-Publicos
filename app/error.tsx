"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap page">
      <h1>Não foi possível carregar esta página</h1>
      <p role="alert">
        Tente novamente. Se estiver usando filtros, volte ao catálogo para
        revisar a busca.
      </p>
      <button className="btn" onClick={reset}>
        Tentar novamente
      </button>
      <p>
        <a href="/cursos/">Voltar ao catálogo</a>
      </p>
    </main>
  );
}
