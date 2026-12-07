# Entrada em produção — ainda bloqueada
- [ ] Hospedagem Node definida; não utilizar export estático do protótipo.
- [x] Backup e restauração ensaiados em PostgreSQL 16.16 local com dados sintéticos.
- [ ] PostgreSQL separado com TLS, política de cópias e restauração conferidos na infraestrutura de destino.
- [ ] Homologação protegida por controle de acesso na borda, sem indexação.
- [x] CSV oficial localizado e importação por arquivo preparada para revisão editorial.
- [x] Primeira oferta da EV.G revisada, publicada e arquivada no ensaio local.
- [ ] Frequência e autorização de coleta remota e validação em homologação protegida.
- [ ] Revisão editorial de dados reais; nenhuma fixture em catálogo de produção.
- [ ] Revisão de autenticação, CSRF, rate limiting e política de proxy; Entra/MFA avaliado.
- [ ] Revisão jurídica, responsável pelo tratamento e canal de exclusão definido.
- [ ] Revisar as condições de operação em [Adequação à LGPD](../privacy/lgpd-assessment.md). Validar aviso e canal do controlador no ambiente de destino. Habilitar relatos somente após aprovação da finalidade, retenção e compartilhamento.
- [x] Ações do workflow fixadas pelos commits da tag v4 verificados nos repositórios oficiais.
- [ ] CI executado no repositório GitHub autorizado.
- [ ] E-mails reais continuam desabilitados até provedor, verificação e consentimento homologados.
- [ ] Teste manual de teclado e leitor de tela por pessoa usuária; auditoria de acessibilidade.
- [ ] Responsáveis por incidentes, importação e aprovação designados.
- [ ] Checklist de migrations e rollback aprovado pelo operador.

Nenhum deploy de produção é automatizado.

A liberação do fluxo automático segue o [roteiro por fonte](automatic-publication-release.md), que inclui o piloto, monitoramento e procedimentos de pausa e reversão.
