# Identificação institucional e canais da Klivfy

O rodapé do Curso Público e os Termos de Uso identificam a Klivfy Tecnologia e Consultoria em TI LTDA, CNPJ 68.027.889/0001-34. Os dados corporativos vêm do [site oficial](https://klivfy.com/pt-BR). As páginas de [Termos de Uso](https://klivfy.com/pt-BR/termos-de-uso) e [Política de Privacidade](https://klivfy.com/pt-BR/privacidade) da Klivfy servem como referência.

Os documentos do Curso Público ficam em `/termos/` e `/privacidade/`. Os textos se aplicam ao catálogo e orientam o visitante a consultar a fonte oficial antes de se inscrever. Os Termos estão identificados como versão preliminar para revisão de lançamento.

| Canal | Configuração | O que conferir antes de ativar |
|---|---|---|
| Suporte técnico | `KLIVFY_SUPPORT_ENABLED=true` exibe a [Central de Suporte da Klivfy](https://klivfy.com/pt-BR/suporte). | A equipe identifica e encaminha chamados do Curso Público. O link aparece no rodapé, nos Termos e em Para instituições. |
| Contato institucional | `KLIVFY_INSTITUTIONAL_CONTACT_ENABLED=true` exibe `contato@klivfy.com`. | A equipe recebe e encaminha mensagens sobre parcerias e colaboração. A página orienta a incluir “Curso Público” no assunto e o link da fonte oficial quando houver. |
| Direitos de titulares | Configurar `PRIVACY_CONTROLLER_NAME` e `PRIVACY_CONTACT_EMAIL` após confirmação. | Confirmar quem decide sobre o tratamento do catálogo. Caso seja a Klivfy, os valores candidatos são a razão social acima e `privacidade@klivfy.com`. Confirmar que a caixa recebe e encaminha pedidos do projeto. |
| Correções nas ofertas | Usar **Reportar informação incorreta** na ficha do curso quando o recebimento de relatos estiver habilitado. | O fluxo editorial segue a configuração de privacidade do MVP. Ativar um canal corporativo não habilita o recebimento de relatos em produção. |

As duas opções de atendimento corporativo começam desabilitadas. Em desenvolvimento, teste ou homologação, a página Para instituições exibe o formulário demonstrativo enquanto o canal institucional estiver inativo. Em produção, a página oferece somente os canais efetivamente ativados. Aplicam-se também os critérios de lançamento em [Adequação à LGPD](../privacy/lgpd-assessment.md).
