import type { Request, Response } from "express";
import { rateLimit, type Options } from "express-rate-limit";
import type { Env } from "../../config/env.js";
import { getRequestContext } from "../context/request-context.js";
import { AppError } from "../errors/app-error.js";

const MINUTE = 60_000;

function waitText(res: Response): string {
  const seconds = Number(res.getHeader("Retry-After")) || 60;
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function limit(options: Pick<Options, "windowMs" | "limit"> & Partial<Options>) {
  return rateLimit({
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, res, next) => next(new AppError(429, "RATE_LIMITED", `Too many requests. Try again in ${waitText(res)}.`)),
    ...options,
  });
}

/** Counts for the signed-in person, so colleagues who share an internet address don't use up each other's. */
const perPerson = (req: Request) => `user:${getRequestContext()?.userId ?? req.ip}`;

function createLimits(env: Env) {
  const guesses = { windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS, limit: env.AUTH_RATE_LIMIT_MAX };
  return {
    /** Everything one internet address sends. */
    address: limit({ windowMs: MINUTE, limit: env.RATE_LIMIT_PER_ADDRESS, skip: (req) => req.path === "/health" }),
    /** Everything one signed-in person sends. */
    person: limit({ windowMs: MINUTE, limit: env.RATE_LIMIT_PER_PERSON, keyGenerator: perPerson }),
    /** Only wrong attempts count, so an office where everyone signs in at nine isn't shut out. */
    signIn: limit({ ...guesses, skipSuccessfulRequests: true, requestWasSuccessful: (_req, res) => res.statusCode !== 401 }),
    /** Wrong current passwords and wrong two-step codes of someone who is signed in. */
    ownPassword: limit({ ...guesses, keyGenerator: perPerson, skipSuccessfulRequests: true }),
    newCompany: limit({ windowMs: 60 * MINUTE, limit: env.RATE_LIMIT_NEW_COMPANIES }),
    resetPassword: limit({ windowMs: 15 * MINUTE, limit: 30, keyGenerator: perPerson }),
    /** Works out everyone's pay each time. */
    payroll: limit({ windowMs: MINUTE, limit: 30, keyGenerator: perPerson }),
  };
}

const limitsOf = new WeakMap<Env, ReturnType<typeof createLimits>>();

/**
 * The same limits for every router of one app, or each router would count on its own.
 * Kept in memory: enough for one server. With more, give them a shared store such as Redis.
 */
export function rateLimits(env: Env) {
  let limits = limitsOf.get(env);
  if (!limits) limitsOf.set(env, (limits = createLimits(env)));
  return limits;
}
