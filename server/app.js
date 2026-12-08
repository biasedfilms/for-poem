import { createHash } from "node:crypto";
import {
  configuredAuth,
  issueInvite,
  login,
  logout,
  rateLimit,
  redeemInvite,
  requireSession,
  revokeRecipient,
} from "./auth.js";
import {
  changeContent,
  createContent,
  creatorIndex,
  creatorItem,
  creatorRevision,
  creatorRevisions,
  readPublication,
  validContentId,
} from "./content.js";
import {
  pushAvailable,
  sendPush,
  subscribePush,
  unsubscribePush,
} from "./push.js";
import { accessVault, createVault } from "./vault.js";
import { ApiError, exactKeys, requireValue } from "./validation.js";

const baseHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function response(value, status = 200, headers = {}) {
  return new Response(status === 304 ? null : JSON.stringify(value), {
    status,
    headers: { ...baseHeaders, ...headers },
  });
}

async function input(request, limit = 64 * 1024) {
  requireValue(
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ===
      "application/json",
    400,
    "json_required",
  );
  const declared = request.headers.get("content-length");
  requireValue(
    !declared || (/^\d{1,10}$/u.test(declared) && Number(declared) <= limit),
    413,
    "payload_too_large",
  );
  requireValue(request.body, 400, "json_required");
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        throw new ApiError(413, "payload_too_large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Buffer.concat(chunks, total),
      ),
    );
  } catch {
    throw new ApiError(400, "invalid_json");
  }
}

function offset(url) {
  const page = url.searchParams.get("offset") ?? "0";
  requireValue(/^(?:[0-7]0|0)$/u.test(page));
  return Number(page);
}

function routePath(url) {
  if (url.pathname !== "/api/bridge") return url.pathname;
  const route = url.searchParams.get("route") ?? "";
  return /^[A-Za-z0-9_/-]{1,128}$/u.test(route) ? `/api/${route}` : "";
}

export function environmentConfig(environment = process.env) {
  let origin;
  try {
    const url = new URL(environment.APP_ORIGIN);
    const local =
      !environment.VERCEL &&
      url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (
      (url.protocol === "https:" || local) &&
      url.origin === environment.APP_ORIGIN
    )
      origin = url.origin;
  } catch {
    // An unset or invalid origin disables hosted services.
  }
  return {
    origin,
    insecureLocal: Boolean(origin?.startsWith("http://")),
    onVercel: environment.VERCEL === "1",
    passwordHash: environment.ADMIN_PASSWORD_HASH,
    rateKey: environment.RATE_LIMIT_KEY,
    vapid:
      environment.VAPID_PUBLIC_KEY &&
      environment.VAPID_PRIVATE_KEY &&
      environment.VAPID_SUBJECT
        ? {
            publicKey: environment.VAPID_PUBLIC_KEY,
            privateKey: environment.VAPID_PRIVATE_KEY,
            subject: environment.VAPID_SUBJECT,
          }
        : null,
  };
}

export function makeApp(pool, config, { pushSender } = {}) {
  return async function handle(request) {
    const url = new URL(request.url);
    const path = routePath(url);
    const method = request.method;
    try {
      requireValue(path.startsWith("/api/"), 404, "not_found");
      requireValue(
        pool && config.origin && configuredAuth(config),
        503,
        "unavailable",
      );
      if (method !== "GET") {
        requireValue(
          ["POST", "PATCH", "DELETE", "PUT"].includes(method),
          405,
          "method_denied",
        );
        requireValue(
          request.headers.get("origin") === config.origin,
          403,
          "origin_denied",
        );
        requireValue(
          request.headers.get("sec-fetch-site") !== "cross-site",
          403,
          "origin_denied",
        );
      }
      if (method === "GET" && path === "/api/content/public") {
        const result = await readPublication(pool, "public", offset(url));
        const etag = `"${createHash("sha256").update(JSON.stringify(result)).digest("base64url")}"`;
        const headers = {
          ETag: etag,
          "Cache-Control": "public, max-age=0, must-revalidate",
          "Vercel-CDN-Cache-Control": "public, s-maxage=15",
        };
        return request.headers.get("if-none-match") === etag
          ? response(null, 304, headers)
          : response(result, 200, headers);
      }
      if (method === "GET" && path === "/api/content/recipient") {
        const session = await requireSession(
          pool,
          config,
          request,
          "recipient",
        );
        return response({
          ...(await readPublication(pool, "recipient", offset(url))),
          csrf: session.csrf,
        });
      }
      if (method === "POST" && path === "/api/recipient/redeem") {
        const { csrf, cookie } = await redeemInvite(
          pool,
          config,
          request,
          await input(request, 2048),
        );
        return response({ csrf }, 200, { "Set-Cookie": cookie });
      }
      if (method === "GET" && path === "/api/push/config") {
        return response(
          pushAvailable(config)
            ? { available: true, publicKey: config.vapid.publicKey }
            : { available: false },
        );
      }
      if (method === "POST" && path === "/api/push/subscribe") {
        await subscribePush(pool, config, request, await input(request, 4096));
        return response({ subscribed: true }, 201);
      }
      if (method === "POST" && path === "/api/push/unsubscribe") {
        await unsubscribePush(
          pool,
          config,
          request,
          await input(request, 4096),
        );
        return response({ unsubscribed: true });
      }
      if (method === "POST" && path === "/api/sync/vault") {
        return response(
          await createVault(
            pool,
            config,
            request,
            await input(request, 360 * 1024),
          ),
          201,
        );
      }
      const vault = path.match(/^\/api\/sync\/vault\/([A-Za-z0-9_-]{22})$/u);
      if (vault && ["GET", "PUT", "DELETE"].includes(method)) {
        const body =
          method === "GET"
            ? null
            : await input(request, method === "PUT" ? 360 * 1024 : 2048);
        return response(
          await accessVault(pool, config, request, vault[1], body),
        );
      }
      if (method === "POST" && path === "/api/studio/login") {
        const { csrf, cookie } = await login(
          pool,
          config,
          request,
          await input(request, 2048),
        );
        return response({ csrf, role: "admin" }, 200, { "Set-Cookie": cookie });
      }
      if (method === "POST" && path === "/api/recipient/logout") {
        const session = await requireSession(
          pool,
          config,
          request,
          "recipient",
          true,
        );
        requireValue(exactKeys(await input(request, 2048), []));
        return response({ signedOut: true }, 200, {
          "Set-Cookie": await logout(pool, config, session),
        });
      }
      if (path.startsWith("/api/studio/")) {
        const session = await requireSession(
          pool,
          config,
          request,
          "admin",
          method !== "GET",
        );
        if (method === "GET" && path === "/api/studio/session")
          return response({ role: "admin", csrf: session.csrf });
        if (method === "POST" && path === "/api/studio/logout") {
          requireValue(exactKeys(await input(request, 2048), []));
          return response({ signedOut: true }, 200, {
            "Set-Cookie": await logout(pool, config, session),
          });
        }
        if (method === "GET" && path === "/api/studio/content")
          return response({ items: await creatorIndex(pool) });
        if (method === "POST" && path === "/api/studio/content")
          return response(
            await createContent(pool, config, request, await input(request)),
            201,
          );
        if (method === "POST" && path === "/api/studio/import")
          return response(
            {
              items: await createContent(
                pool,
                config,
                request,
                await input(request, 512 * 1024),
                true,
              ),
            },
            201,
          );
        if (method === "POST" && path === "/api/studio/invites") {
          requireValue(exactKeys(await input(request, 2048), []));
          return response(
            {
              invite: await issueInvite(pool, config, request),
              expiresInHours: 48,
            },
            201,
          );
        }
        if (method === "POST" && path === "/api/studio/invites/revoke") {
          const confirmation = await input(request, 2048);
          requireValue(
            exactKeys(confirmation, ["confirm"]) &&
              confirmation.confirm === true,
          );
          await revokeRecipient(pool, config, request);
          return response({ revoked: true });
        }
        if (method === "POST" && path === "/api/studio/push/send")
          return response(
            await sendPush(
              pool,
              config,
              request,
              await input(request, 2048),
              pushSender,
            ),
            202,
          );
        const parts = path.split("/").slice(4);
        const [id, action, version, extra] = parts;
        if (
          path.startsWith("/api/studio/content/") &&
          validContentId(id) &&
          !extra
        ) {
          if (method === "GET" && !action)
            return response(await creatorItem(pool, id));
          if (method === "GET" && action === "revisions") {
            if (!version)
              return response({ revisions: await creatorRevisions(pool, id) });
            if (/^[1-9][0-9]{0,5}$/u.test(version))
              return response(await creatorRevision(pool, id, Number(version)));
          }
          if (method === "PATCH" && !action)
            return response(
              await changeContent(
                pool,
                config,
                request,
                id,
                "save",
                await input(request),
              ),
            );
          if (
            method === "POST" &&
            !version &&
            ["publish", "discard", "withdraw", "rollback"].includes(action)
          ) {
            return response(
              await changeContent(
                pool,
                config,
                request,
                id,
                action,
                await input(request, 2048),
              ),
            );
          }
        }
      }
      return response({ code: "not_found", messageKey: "api.not_found" }, 404);
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 503;
      const code = error instanceof ApiError ? error.code : "unavailable";
      return response(
        { code, messageKey: `api.${code}` },
        status,
        status === 429 ? { "Retry-After": "60" } : {},
      );
    }
  };
}
