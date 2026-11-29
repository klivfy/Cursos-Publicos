# Conectores
Fontes FIXTURE disponíveis após db:seed: uma por sigla dos 24 exemplos locais. Execute pelo painel /admin/fontes ou pelos scripts de importação com administrador ativo.

```sh
npm run import:fixtures -- --dry-run
npm run import:source -- --source=fixture-ifrs
```

ADMIN_BOOTSTRAP_EMAIL identifica o responsável de CLI. O comando consulta o papel ativo no banco; não cria credencial. Nenhum conector publica.
EV.G: adaptador desabilitado. Consulte first-real-source.md.
