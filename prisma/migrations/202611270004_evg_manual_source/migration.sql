-- The public download is consumed only as a local file by the administrator CLI.
INSERT INTO "Institution" ("id", "name", "slug", "acronym", "publicSphere", "officialUrl", "updatedAt")
VALUES ('enap-catalog-institution', 'Escola Nacional de Administração Pública', 'enap', 'Enap', 'FEDERAL', 'https://enap.gov.br/', CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "Source" ("id", "key", "name", "institutionId", "type", "baseUrl", "termsUrl", "publicAccessConfirmed", "collectionAllowed", "active", "updatedAt")
SELECT 'evg-catalog-file-source', 'evg-catalog-file', 'EV.G · catálogo oficial (arquivo local)', "id", 'MANUAL',
  'https://api-evg.enap.gov.br/v1/cursos/exportar/csv', NULL,
  true, false, true, CURRENT_TIMESTAMP
FROM "Institution" WHERE "slug" = 'enap'
ON CONFLICT ("key") DO NOTHING;
