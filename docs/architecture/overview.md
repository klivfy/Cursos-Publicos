# Arquitetura do MVP
Next.js 15 App Router, React 19, TypeScript estrito e Prisma 6 sobre PostgreSQL 16. Monólito modular: apresentação em app/ e public/js/; serviços em src/modules/; conectores em src/connectors/; banco em src/lib/database.ts.

O frontend existente (verde, marfim, Inter local, ilustrações SVG e tokens) permanece. Os renderizadores HTML legados recebem DTOs escapados; não consultam Prisma. Páginas administrativas usam React e serviços com autorização no servidor.

O catálogo lê exclusivamente Course.publishedData, ligado à instituição e à fonte. Course armazena os dados atuais, com controle de versão. Uma importação de conector habilitado pode publicar automaticamente um snapshot validado. Se a validação bloquear a oferta, o catálogo preserva o último snapshot válido.

PostgreSQL também mantém sessões opacas, limites de requisição, histórico e execuções. Não há Redis, serviço de busca, fila distribuída ou dependência externa obrigatória.

O manifesto antigo de hospedagem estática pertence ao protótipo já publicado. Este MVP requer processo Node e banco; não pode ser implantado como diretório out/. Nenhum deploy foi feito.
