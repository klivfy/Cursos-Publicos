export default function NotFound() {
  return (
    <main className="wrap page">
      <a href="/" className="brand">
        Curso Público
      </a>
      <section className="empty">
        <h1>Curso ou página indisponível</h1>
        <p>Confira o endereço ou procure outra oportunidade no catálogo.</p>
        <a className="btn" href="/cursos/">
          Encontrar cursos
        </a>
      </section>
      <p>
        Confirme prazos, vagas e requisitos na fonte oficial da instituição.
      </p>
    </main>
  );
}
