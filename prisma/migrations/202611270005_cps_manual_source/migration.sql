INSERT INTO "Institution" ("id", "name", "slug", "acronym", "publicSphere", "stateCode", "city", "officialUrl", "updatedAt")
VALUES ('cps-mooc-institution', 'Centro Paula Souza', 'centro-paula-souza', 'CPS', 'STATE', 'SP', 'São Paulo', 'https://www.cps.sp.gov.br/', CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "Source" ("id", "key", "name", "institutionId", "type", "baseUrl", "publicAccessConfirmed", "collectionAllowed", "active", "updatedAt")
SELECT 'cps-mooc-source', 'cps-mooc', 'Centro Paula Souza · catálogo MOOC', "id", 'MANUAL',
  'https://cursosmooc.cps.sp.gov.br/', true, false, true, CURRENT_TIMESTAMP
FROM "Institution" WHERE "slug" = 'centro-paula-souza'
ON CONFLICT ("key") DO NOTHING;
