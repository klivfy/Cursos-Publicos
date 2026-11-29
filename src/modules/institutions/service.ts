import { database } from "../../lib/database";
export async function listInstitutions() {
  return database().institution.findMany({
    where: { active: true },
    select: {
      id: true,
      name: true,
      slug: true,
      acronym: true,
      publicSphere: true,
      stateCode: true,
      city: true,
    },
    orderBy: { name: "asc" },
    take: 200,
  });
}
