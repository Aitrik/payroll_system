import type { Prisma } from "@prisma/client";

/** What every new company starts with. All of it can be changed or deleted. */
export const addStarterLeaveTypes = (tx: Prisma.TransactionClient, companyId: bigint) =>
  tx.leaveType.createMany({
    data: [
      { companyId, name: "Casual leave", code: "CL", paid: true },
      { companyId, name: "Sick leave", code: "SL", paid: true },
      { companyId, name: "Unpaid leave", code: "UL", paid: false },
    ],
  });
