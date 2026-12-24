import type { Prisma } from "@prisma/client";

/** What every new company starts with. Admins and HR can change or delete all of it. */
const COMPONENTS = [
  { code: "BASIC", name: "Basic", type: "earning", calculationType: "pct_of_ctc", defaultValue: 50 },
  { code: "HRA", name: "HRA", type: "earning", calculationType: "pct_of_basic", defaultValue: 40 },
  { code: "CONV", name: "Conveyance", type: "earning", calculationType: "flat", defaultValue: 1600 },
  { code: "SPL", name: "Special Allowance", type: "earning", calculationType: "residual", defaultValue: 0 },
  { code: "PF", name: "Provident Fund", type: "deduction", calculationType: "statutory_pf", defaultValue: 0 },
  { code: "BASICFIX", name: "Basic (fixed)", type: "earning", calculationType: "flat", defaultValue: 20_000 },
] as const;

const STRUCTURES = [
  { name: "With PF", codes: ["BASIC", "HRA", "CONV", "SPL", "PF"] },
  { name: "No PF", codes: ["BASIC", "HRA", "CONV", "SPL"] },
  { name: "Fixed Basic with PF", codes: ["BASICFIX", "SPL", "PF"] },
];

export async function addStarterSalaries(tx: Prisma.TransactionClient, companyId: bigint): Promise<void> {
  const components = await tx.salaryComponent.createManyAndReturn({
    data: COMPONENTS.map((c, i) => ({ ...c, companyId, displayOrder: i + 1 })),
    select: { id: true, code: true },
  });
  const structures = await tx.salaryStructure.createManyAndReturn({
    data: STRUCTURES.map(({ name }) => ({ companyId, name })),
    select: { id: true, name: true },
  });
  const componentIds = new Map(components.map((c) => [c.code, c.id]));
  const structureIds = new Map(structures.map((s) => [s.name, s.id]));
  await tx.salaryStructureComponent.createMany({
    data: STRUCTURES.flatMap(({ name, codes }) =>
      codes.map((code, i) => ({
        companyId,
        salaryStructureId: structureIds.get(name)!,
        salaryComponentId: componentIds.get(code)!,
        displayOrder: i + 1,
      })),
    ),
  });
}
