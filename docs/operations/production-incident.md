# Operação e recuperação em produção

Para investigar falhas, registre horário, rotas afetadas, revisão e sintomas sem incluir credenciais ou dados pessoais. Consulte os erros e logs de runtime do projeto cursos-publicos na Vercel e o estado do banco Toolsfy no Supabase.

Execute os testes de leitura após cada intervenção:

```sh
SMOKE_BASE_URL=https://cp.toolsfy.com.br SMOKE_EXPECTED_ENV=production npm run smoke:check
```

O modo público verifica página inicial, catálogo, detalhe quando há oferta disponível, telas de entrada e redirecionamentos anônimos. A verificação autenticada da versão candidata está no [roteiro de implantação e reversão](editorial-release.md).

Para reverter uma regressão, identifique na Vercel um deployment anterior READY e confirme o projeto, commit e compatibilidade com o esquema atual. Use a opção de rollback no painel e verifique o domínio, healthcheck e smoke test. Registre o deployment anterior e o restaurado. O rollback da aplicação não reverte migrations nem dados. Se houver mudança incompatível no banco, siga o procedimento de restauração e avalie a recuperação antes de alterar o banco.

Confira a política de rollback automático do projeto após a operação e restaure a promoção de deploys futuros conforme as instruções da Vercel. Para incidentes envolvendo dados pessoais, siga o procedimento de privacidade e os prazos aplicáveis.

Referências: [backup e restauração](backup-restore.md), [incidente de privacidade](../privacy/incident-procedure.md) e [rollback na Vercel](https://vercel.com/docs/instant-rollback).
