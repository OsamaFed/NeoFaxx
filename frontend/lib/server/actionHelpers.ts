import "server-only";

import { revalidatePath } from "next/cache";

export {
  MEAL_VIEW_PATHS,
  GOAL_VIEW_PATHS,
  RECIPE_VIEW_PATHS,
  actionFailure,
} from "@/lib/server/actionCore";

export function revalidatePaths(paths: readonly string[]) {
  for (const path of paths) revalidatePath(path);
}
