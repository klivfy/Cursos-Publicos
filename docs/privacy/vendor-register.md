# Fornecedores e ambientes

| Serviço | Uso no Curso Público |
|---|---|
| Vercel | Hospedagem da aplicação Next.js. Os segredos SMTP de homologação devem ficar restritos ao ambiente de preview correspondente. |
| Neon | PostgreSQL de produção após a troca descrita no [ADR 0014](../decisions/0014-banco-no-neon.md), na região `aws-us-east-1` (Estados Unidos). Contrato, subprocessadores e mecanismo de transferência internacional aguardam registro. |
| Supabase · Toolsfy | Banco de produção anterior, preservado como retorno durante a transição. A homologação de contas requer banco separado da produção. |
| GitHub Actions | Validação de pull requests com dados de teste e capturas de tela do MVP. |
| Provedor SMTP das contas públicas | Recebe o destinatário e a mensagem de confirmação ou recuperação. A escolha do provedor, o remetente verificado e os prazos de retenção aguardam confirmação. |
| Ambiente local | PostgreSQL descartável, Playwright e caixa de captura para os testes de conta. |

Antes de ativar o envio externo, registre fornecedor, finalidade, região, subprocessadores, transferências, retenção e contrato.
