"use server";

import { revalidatePath } from "next/cache";
import { getUserId } from "@/lib/auth";
import { scopedDb } from "@/lib/scoped-db";
import { withAction } from "@/lib/action-utils";
import { NotFoundError } from "@/lib/errors";
import { PersonalItemSchema, identitySchema, type PersonalItem } from "@/lib/personal";

type Identity = { id: string; revision: number };

function refresh(id: string) {
  revalidatePath("/personal");
  revalidatePath("/personal/" + id);
  revalidatePath("/summary");
}

export async function savePersonalItem(input: PersonalItem, identity?: Identity) {
  return withAction(async () => {
    const userId = await getUserId();
    const model = scopedDb(userId).personalItem;
    const payload = PersonalItemSchema.parse(input);
    let id: string;
    if (identity !== undefined) {
      const where = identitySchema.parse(identity);
      const result = await model.updateMany({
        where,
        data: { payload, revision: { increment: 1 } },
      });
      if (!result.count) throw new NotFoundError("Item missing or changed");
      id = where.id;
    } else {
      id = (await model.create({ data: { userId, payload } })).id;
    }
    refresh(id);
    return { id };
  })();
}

export async function deletePersonalItem(identity: Identity) {
  return withAction(async () => {
    const userId = await getUserId();
    const where = identitySchema.parse(identity);
    const result = await scopedDb(userId).personalItem.deleteMany({ where });
    if (!result.count) throw new NotFoundError("Item missing or changed");
    refresh(where.id);
    return { id: where.id };
  })();
}
