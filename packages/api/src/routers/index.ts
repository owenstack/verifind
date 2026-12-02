import type { RouterClient } from "@orpc/server";
import { miscellaneousRouter } from "./miscellaneous";
import { notificationsRouter } from "./notifications";
import { tenantRouter } from "./tenant";

export const appRouter = {
	tenant: tenantRouter,
	notifications: notificationsRouter,
	miscellaneous: miscellaneousRouter,
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
