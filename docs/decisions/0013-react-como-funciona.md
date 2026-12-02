# Migração de Como funciona para React

A rota `/como-funciona/` é renderizada por componentes React no servidor. O texto, as etapas de inscrição, o cabeçalho, o rodapé e os links institucionais preservam a jornada da página anterior. Os rótulos do menu, os dados das etapas e os ícones são compartilhados com as páginas que ainda usam o frontend legado.

A parte interativa carrega o menu nativo e atualiza a contagem de favoritos locais ou sincronizados. A página funciona sem consulta ao catálogo. O conteúdo, o título e os links diretos ficam disponíveis com JavaScript desativado.

Os testes cobrem navegação por teclado, retorno do foco ao fechar o menu, página atual, acesso ao catálogo sem JavaScript, favoritos da conta, axe e leiaute a 320 px. A conferência com leitor de tela real permanece no roteiro de acessibilidade.

## Comparação local

Comparei as duas versões em builds de produção locais, com cinco contextos novos no Chromium, tela de 375 × 812 e dois favoritos sintéticos. A tabela mostra as medianas. Os bytes são os tamanhos codificados das respostas, registrados pela API de desempenho do navegador.

| Medida | Versão anterior | React |
| --- | ---: | ---: |
| HTML | 6.853 bytes | 6.921 bytes |
| JavaScript carregado | 132.679 bytes | 106.001 bytes |
| Requisições de scripts | 16 | 6 |
| Tempo até o primeiro byte | 46,4 ms | 48,3 ms |
| Primeira pintura de conteúdo | 260 ms | 204 ms |

A carga de JavaScript caiu 20,1%. Os tempos são observações em loopback. A comparação conferiu o texto principal, a hierarquia dos títulos, os links do menu e do rodapé, a indicação da página atual e o retorno do foco.
