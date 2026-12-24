import type { SetEntry, SetValuePatch } from "@/types";

export type SetFieldPatch = SetValuePatch &
  Partial<Pick<SetEntry, "done" | "type" | "jointPain">>;
