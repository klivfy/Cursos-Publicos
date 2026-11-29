# Auditoria inicial · 26 de novembro de 2026

Referência: commit b971c9b5ad4765f1332e06343dc02f82934a5011. Alterações de MVP em worktree e branch locais separados. O site privado publicado corresponde à exportação do protótipo.

## Inventário

| Item | Evidência |
|---|---|
| Runtime | Node 24.22.3, npm 11.19.1, package-lock.json. README recomendava Node 22+. |
| Framework | Next 15.5.29, App Router, React, TypeScript estrito para TSX, Tailwind/PostCSS e CSS próprio. |
| Estrutura | app/[[...path]]/page.tsx gera páginas no build. app/layout.tsx, app/not-found.tsx, public/js/{ui,shell,pages,catalog,forms,system,main}.js, public/style.css, public/art, public/inter.woff2. |
| Rotas | /, /cursos, /cursos/[slug], /favoritos, /alertas, /como-funciona, /para-instituicoes, /privacidade, /acessibilidade, /design-system. |
| Persistência | public/cursos.json, 24 slugs. A página importa o JSON no servidor e o navegador o baixa inteiro. Favoritos em localStorage. |
| Formulários | Validação HTML/JS e confirmação local. Sem autenticação, banco, e-mail ou API transacional. Links externos aos portais oficiais. |
| Implantação | .openai/hosting.json aponta para out; next.config.mjs exporta estático. scripts/dev.mjs adapta argumentos de preview para servidor de arquivos. Ausência de CI e de configuração de segredos da aplicação. |
| Testes | node:test, Playwright, axe-core, 18 PNG em screenshots/. Variáveis de teste BASE_URL, TEST_EXPORT e CHROMIUM_PATH. |

## Execução a partir da versão original

| Comando | Resultado |
|---|---|
| npm ci | 159 pacotes, sucesso. Aviso de configuração http-proxy do executor e de depreciação do ESLint 9.39.5. |
| npm run lint / npm run typecheck | Ambos finalizaram com código 0. ESLint verificava apenas três regras. |
| npm test | 3/3 passaram. |
| npm run build | Exportação concluída. Aviso sobre ausência do plugin ESLint do Next. |
| TEST_EXPORT=1 CHROMIUM_PATH=/tmp/chromium npm run test:e2e | 14/14 passaram; incluiu axe, teclado, contraste forçado, 320 px e zoom. |
| npm audit --json | Duas entradas no grafo: postcss (alta) e next (moderada transitiva). O registry aponta problemas de mapas de origem e serialização em PostCSS; conferir lock atualizado antes de liberar. |
| npm outdated --json | Majors disponíveis para Next, TypeScript, ESLint e tipos Node. Evitar atualização em bloco. |
| git ls-files e busca por padrões de tokens, chaves privadas e URLs com senha | Nenhuma ocorrência nos arquivos rastreados do baseline. A busca tem cobertura limitada a padrões conhecidos. |

## Achados e decisões

- As três ofertas da instituição fictícia não têm URL. Três cursos estão encerrados. Os indicadores da home são valores ilustrativos; prazos e verificação usam texto fixo. O seed conserva cada slug e separa registros de demonstração.
- O renderizador interpola strings que inicialmente vinham só do JSON versionado. A entrada de texto externo exige escape no ponto de apresentação e validação explícita de URL. As regras de acesso ficarão no servidor.
- A busca filtra e pagina no navegador. Migrar para PostgreSQL mantendo os parâmetros, chips e estrutura visual. Separar o conteúdo publicado do rascunho mutável.
- Há importações JS sem uso, inclusive brand/demo em módulos de páginas. Evitar revisão cosmética global. Os testes automatizados não substituem ensaio com leitor de tela.
- Docker, daemon e ferramentas PostgreSQL de sistema ausentes neste executor. Entregar Compose e exercitar as migrações e a aplicação com uma distribuição PostgreSQL 16 local isolada.
- Usar o runtime Node de Next para rotas dinâmicas. Validar banco vazio, seed repetido, publicação concorrente, sinais de mudança e controle por papel, antes de atualizar a documentação. Nenhum deploy de produção nesta etapa.

