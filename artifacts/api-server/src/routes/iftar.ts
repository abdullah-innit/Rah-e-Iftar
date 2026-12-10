import { createHash, randomBytes } from "node:crypto";
import { Router, type ErrorRequestHandler, type IRouter, type Request, type Response } from "express";
import {
  CancelReservationParams, CancelReservationResponse, CollectMealBody, CollectMealParams,
  CollectMealResponse, CreateMealBody, CreateMealParams, CreateMealResponse, GetImpactResponse,
  GetProviderDashboardParams, GetProviderDashboardResponse, ListDemoProvidersResponse,
  ListMealsResponse, ListMyReservationsResponse, ReserveMealBody, ReserveMealResponse,
  UpdateMealBody, UpdateMealParams, UpdateMealResponse, VerifyPickupBody, VerifyPickupParams,
  VerifyPickupResponse,
  ApplyForProviderAccessBody, ApplyForProviderAccessResponse, GetProviderAccessResponse,
  GetLiveProviderDashboardResponse, CreateLiveMealBody, CreateLiveMealResponse, UpdateLiveMealBody,
  UpdateLiveMealParams, UpdateLiveMealResponse, VerifyLivePickupBody, VerifyLivePickupResponse,
  CollectLiveMealBody, CollectLiveMealResponse,
  ListDemoMealsResponse, ListMyDemoReservationsResponse, ReserveDemoMealBody, ReserveDemoMealResponse,
  CancelDemoReservationParams, CancelDemoReservationResponse,
} from "@workspace/api-zod";
import * as store from "../lib/iftar-store";
import { applyForAccess, providerAccess, requireLiveProvider, requireProviderAccount } from "../lib/iftar-provider-access";

const routes: IRouter = Router();

function read<T>(schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } }, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.join(".");
  throw new store.IftarError(400, `${field ? `${field}: ` : ""}${issue?.message ?? "Invalid input."}`);
}

const cookieName = "iftar_browser";
function browserKey(req: Request, res: Response) {
  const existing: unknown = req.cookies?.[cookieName];
  const good = typeof existing === "string" && /^[0-9a-f]{64}$/.test(existing);
  const token = good ? existing : randomBytes(32).toString("hex");
  if (!good) {
    const secure = req.secure || req.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
    res.cookie(cookieName, token, {
      httpOnly: true, secure, sameSite: secure ? "none" : "lax", partitioned: secure,
      maxAge: 90 * 24 * 60 * 60 * 1000, path: "/api",
    });
  }
  return createHash("sha256").update(token).digest("hex");
}

routes.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  const site = req.get("sec-fetch-site");
  if (req.method !== "GET" && site && site !== "same-origin" && site !== "none") {
    next(new store.IftarError(403, "Make this change from the Raah-e-Iftar app."));
    return;
  }
  next();
});

routes.get("/listings", async (req, res): Promise<void> => {
  browserKey(req, res); // Establish the anonymous session before the first reservation.
  res.json(ListMealsResponse.parse(await store.listMeals(false)));
});

routes.get("/demo/listings", async (req, res): Promise<void> => {
  browserKey(req, res);
  res.json(ListDemoMealsResponse.parse(await store.listMeals(true)));
});

routes.get("/impact", async (_req, res): Promise<void> => {
  res.json(GetImpactResponse.parse(await store.impact()));
});

routes.get("/reservations", async (req, res): Promise<void> => {
  res.json(ListMyReservationsResponse.parse(await store.myReservations(browserKey(req, res), false)));
});

routes.post("/reservations", async (req, res): Promise<void> => {
  const input = read(ReserveMealBody, req.body);
  res.status(201).json(ReserveMealResponse.parse(await store.reserveMeal(input.listingId, browserKey(req, res), false)));
});

routes.post("/reservations/:id/cancel", async (req, res): Promise<void> => {
  const { id } = read(CancelReservationParams, req.params);
  res.json(CancelReservationResponse.parse(await store.cancelReservation(id, browserKey(req, res), false)));
});

routes.get("/demo/reservations", async (req, res): Promise<void> => {
  res.json(ListMyDemoReservationsResponse.parse(await store.myReservations(browserKey(req, res), true)));
});

routes.post("/demo/reservations", async (req, res): Promise<void> => {
  const input = read(ReserveDemoMealBody, req.body);
  res.status(201).json(ReserveDemoMealResponse.parse(await store.reserveMeal(input.listingId, browserKey(req, res), true)));
});

routes.post("/demo/reservations/:id/cancel", async (req, res): Promise<void> => {
  const { id } = read(CancelDemoReservationParams, req.params);
  res.json(CancelDemoReservationResponse.parse(await store.cancelReservation(id, browserKey(req, res), true)));
});

routes.get("/demo/providers", async (_req, res): Promise<void> => {
  res.json(ListDemoProvidersResponse.parse(await store.demoProviders()));
});

routes.get("/demo/providers/:providerId", async (req, res): Promise<void> => {
  const { providerId } = read(GetProviderDashboardParams, req.params);
  res.json(GetProviderDashboardResponse.parse(await store.providerDashboard(await store.requireDemoProvider(providerId))));
});

function trimFields(raw: unknown) {
  return raw && typeof raw === "object"
    ? Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value]))
    : raw;
}

function validateMeal(req: Request, schema: typeof CreateMealBody) {
  const clean = trimFields(req.body);
  const input = read(schema, clean);
  const deadline = (clean as { deadline?: unknown })?.deadline;
  if (typeof deadline !== "string" || !/T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(deadline)) {
    throw new store.IftarError(400, "Provide a collection deadline with a time zone.");
  }
  if (input.published && input.deadline.getTime() <= Date.now()) {
    throw new store.IftarError(400, "The collection deadline must be in the future to publish.");
  }
  if ((input.latitude == null) !== (input.longitude == null)) {
    throw new store.IftarError(400, "Provide both map coordinates or leave both blank.");
  }
  return { ...input, latitude: input.latitude ?? null, longitude: input.longitude ?? null };
}

routes.post("/demo/providers/:providerId/listings", async (req, res): Promise<void> => {
  const { providerId } = read(CreateMealParams, req.params);
  const provider = await store.requireDemoProvider(providerId);
  res.status(201).json(CreateMealResponse.parse(await store.saveMeal(provider, validateMeal(req, CreateMealBody))));
});

routes.put("/demo/providers/:providerId/listings/:id", async (req, res): Promise<void> => {
  const { providerId, id } = read(UpdateMealParams, req.params);
  const provider = await store.requireDemoProvider(providerId);
  res.json(UpdateMealResponse.parse(await store.saveMeal(provider, validateMeal(req, UpdateMealBody), id)));
});

routes.post("/demo/providers/:providerId/verify", async (req, res): Promise<void> => {
  const { providerId } = read(VerifyPickupParams, req.params);
  const input = read(VerifyPickupBody, req.body);
  res.json(VerifyPickupResponse.parse(await store.pickup(await store.requireDemoProvider(providerId), input.listingId, input.code, false)));
});

routes.post("/demo/providers/:providerId/collect", async (req, res): Promise<void> => {
  const { providerId } = read(CollectMealParams, req.params);
  const input = read(CollectMealBody, req.body);
  res.json(CollectMealResponse.parse(await store.pickup(await store.requireDemoProvider(providerId), input.listingId, input.code, true)));
});

routes.get("/provider/access", async (req, res): Promise<void> => {
  res.json(GetProviderAccessResponse.parse(await providerAccess(requireProviderAccount(req))));
});

routes.post("/provider/access", async (req, res): Promise<void> => {
  const accountId = requireProviderAccount(req);
  const input = read(ApplyForProviderAccessBody, trimFields(req.body));
  res.status(201).json(ApplyForProviderAccessResponse.parse(await applyForAccess(accountId, input)));
});

routes.get("/provider", async (req, res): Promise<void> => {
  res.json(GetLiveProviderDashboardResponse.parse(await store.providerDashboard(await requireLiveProvider(req))));
});

routes.post("/provider/listings", async (req, res): Promise<void> => {
  const provider = await requireLiveProvider(req);
  res.status(201).json(CreateLiveMealResponse.parse(await store.saveMeal(provider, validateMeal(req, CreateLiveMealBody))));
});

routes.put("/provider/listings/:id", async (req, res): Promise<void> => {
  const provider = await requireLiveProvider(req);
  const { id } = read(UpdateLiveMealParams, req.params);
  res.json(UpdateLiveMealResponse.parse(await store.saveMeal(provider, validateMeal(req, UpdateLiveMealBody), id)));
});

routes.post("/provider/verify", async (req, res): Promise<void> => {
  const provider = await requireLiveProvider(req);
  const input = read(VerifyLivePickupBody, req.body);
  res.json(VerifyLivePickupResponse.parse(await store.pickup(provider, input.listingId, input.code, false)));
});

routes.post("/provider/collect", async (req, res): Promise<void> => {
  const provider = await requireLiveProvider(req);
  const input = read(CollectLiveMealBody, req.body);
  res.json(CollectLiveMealResponse.parse(await store.pickup(provider, input.listingId, input.code, true)));
});

const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof store.IftarError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  req.log.error({ err: error }, "Iftar request failed");
  res.status(500).json({ error: "Raah-e-Iftar couldn't complete this request. Please try again." });
};
routes.use(errorHandler);

export default routes;
