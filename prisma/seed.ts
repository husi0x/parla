import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const initialInvites = [
    { code: "LINGO-USER-1", label: "Приглашение для пользователя 1", maxUses: 5 },
    { code: "LINGO-USER-2", label: "Приглашение для пользователя 2", maxUses: 5 },
    { code: "LINGO-FAMILY", label: "Семейный доступ", maxUses: 10 },
  ];

  for (const inv of initialInvites) {
    await prisma.inviteCode.upsert({
      where: { code: inv.code },
      update: {},
      create: inv,
    });
  }

  console.log("Seeded invite codes:", initialInvites.map((i) => i.code).join(", "));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
