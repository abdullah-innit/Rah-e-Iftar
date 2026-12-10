import { createHash, randomBytes } from "node:crypto";
import { Router, type ErrorRequestHandler, type IRouter, type Request, type Response } from "express";
import {
  CancelReservationParams, CancelReservationResponse, CollectMealBody, CollectMealParams,
  CollectMealResponse, CreateMealBody, CreateMealParams, CreateMealResponse, GetImpactResponse,
  GetProviderDashboardParams, GetProviderDashboardResponse, ListDemoProvidersResponse,
  ListMealsResponse, ListMyReservationsResponse, ReserveMealBody, ReserveMealResponse,
  UpdateMealBody, UpdateMealParams, UpdateMealResponse, VerifyPickupBody, VerifyPickupParams,
  VerifyPickupResponse,
} from "@workspace/api-zod";
import * as store from "../lib/iftar-store";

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
  res.json(ListMealsResponse.parse(await store.listMeals()));
});

routes.get("/impact", async (_req, res): Promise<void> => {
  res.json(GetImpactResponse.parse(await store.impact()));
});

routes.get("/reservations", async (req, res): Promise<void> => {
  res.json(ListMyReservationsResponse.parse(await store.myReservations(browserKey(req, res))));
});

routes.post("/reservations", async (req, res): Promise<void> => {
  const input = read(ReserveMealBody, req.body);
  res.status(201).json(ReserveMealResponse.parse(await store.reserveMeal(input.listingId, browserKey(req, res))));
});

routes.post("/reservations/:id/cancel", async (req, res): Promise<void> => {
  const { id } = read(CancelReservationParams, req.params);
  res.json(CancelReservationResponse.parse(await store.cancelReservation(id, browserKey(req, res))));
});

routes.get("/demo/providers", async (_req, res): Promise<void> => {
  res.json(ListDemoProvidersResponse.parse(await store.demoProviders()));
});

routes.get("/demo/providers/:providerId", async (req, res): Promise<void> => {
  const { providerId } = read(GetProviderDashboardParams, req.params);
  res.json(GetProviderDashboardResponse.parse(await store.providerDashboard(providerId)));
});

function validateMeal(req: Request, edit: boolean) {
  const raw = req.body;
  const clean = raw && typeof raw === "object"
    ? Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value]))
    : raw;
  const input = read(edit ? UpdateMealBody : CreateMealBody, clean);
  if (typeof clean.deadline !== "string" || !/T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(clean.deadline)) {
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
  res.status(201).json(CreateMealResponse.parse(await store.saveMeal(providerId, validateMeal(req, false))));
});

routes.put("/demo/providers/:providerId/listings/:id", async (req, res): Promise<void> => {
  const { providerId, id } = read(UpdateMealParams, req.params);
  res.json(UpdateMealResponse.parse(await store.saveMeal(providerId, validateMeal(req, true), id)));
});

routes.post("/demo/providers/:providerId/verify", async (req, res): Promise<void> => {
  const { providerId } = read(VerifyPickupParams, req.params);
  const input = read(VerifyPickupBody, req.body);
  res.json(VerifyPickupResponse.parse(await store.pickup(providerId, input.listingId, input.code, false)));
});

routes.post("/demo/providers/:providerId/collect", async (req, res): Promise<void> => {
  const { providerId } = read(CollectMealParams, req.params);
  const input = read(CollectMealBody, req.body);
  res.json(CollectMealResponse.parse(await store.pickup(providerId, input.listingId, input.code, true)));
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
