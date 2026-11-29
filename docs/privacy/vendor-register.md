# Fornecedores e ambientes

| Serviço | Uso no Curso Público |
|---|---|
| Vercel | Hospedagem da aplicação Next.js. Os segredos SMTP de homologação devem ficar restritos ao ambiente de preview correspondente. |
| Supabase · Toolsfy | Banco PostgreSQL usado pela aplicação via Prisma. A homologação de contas requer banco separado da produção. |
| GitHub Actions | Validação de pull requests com dados de teste e capturas de tela do MVP. |
| Provedor SMTP das contas públicas | Recebe o destinatário e a mensagem de confirmação ou recuperação. A escolha do provedor, o remetente verificado e os prazos de retenção aguardam confirmação. |
| Ambiente local | PostgreSQL descartável, Playwright e caixa de captura para os testes de conta. |

Antes de ativar o envio externo, registre fornecedor, finalidade, região, subprocessadores, transferências, retenção e contrato.
