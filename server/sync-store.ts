import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import {
  breakdown,
  today,
  total,
  validate,
  type CollectionAccount,
  type Damage,
  type FileCase,
  type Milestone,
  type Vote,
} from "../src/model.ts";
import { inspect, receive } from "../src/inspection.ts";

export const roomIdSchema = z
  .string()
  .regex(/^PIL-[A-Z0-9]{4}-[A-Z0-9]{4}$/, "Código de sala inválido.");
const tokenSchema = z.string().min(16).max(128);
const authorSchema = z.string().trim().min(1).max(80);
const roleSchema = z.enum(["Coordinación", "Revisión", "Vecino", "Proveedor"]);

export type MemberPresence = {
  id: string;
  name: string;
  role: z.infer<typeof roleSchema>;
  page: string;
  seenAt: number;
};

export type ActivityEntry = {
  version: number;
  at: string;
  author: string;
  role: z.infer<typeof roleSchema>;
  summary: string;
};

type StoredRoom = {
  room: string;
  version: number;
  tokenHash: string;
  viewerTokenHash: string;
  createdAt: string;
  updatedAt: string;
  file: FileCase;
  members: MemberPresence[];
  activity: ActivityEntry[];
};

export type PublicRoomView = {
  room: string;
  version: number;
  access: "editor" | "viewer";
  updatedAt: string;
  storage: "vercel-blob" | "local-fs";
  file: FileCase;
  members: MemberPresence[];
  activity: ActivityEntry[];
};

export class SyncError extends Error {
  status: number;
  latest?: { version: number; updatedAt: string; file: FileCase; activity: ActivityEntry[] };
  constructor(
    message: string,
    status = 400,
    latest?: { version: number; updatedAt: string; file: FileCase; activity: ActivityEntry[] },
  ) {
    super(message);
    this.status = status;
    this.latest = latest;
  }
}

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function randomCode(len: number) {
  const bytes = randomBytes(len);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
function makeRoomId() {
  return `PIL-${randomCode(4)}-${randomCode(4)}`;
}
function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
function safeEqualHex(a: string, b: string) {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

type StorageDriver = {
  kind: "vercel-blob" | "local-fs";
  read(room: string): Promise<{ data: StoredRoom; etag: string } | null>;
  create(room: string, data: StoredRoom): Promise<string>;
  update(room: string, data: StoredRoom, etag: string): Promise<string>;
  readPresence(room: string): Promise<MemberPresence[]>;
  writePresence(room: string, members: MemberPresence[]): Promise<void>;
};

function blobDriver(): StorageDriver {
  const pathOf = (room: string) => `pilar-rooms/${room}/state.json`;
  const presenceOf = (room: string) => `pilar-rooms/${room}/presence.json`;
  return {
    kind: "vercel-blob",
    async read(room) {
      const { get } = await import("@vercel/blob");
      const res = await get(pathOf(room), {
        access: "private",
        useCache: false,
      });
      if (!res || res.statusCode !== 200 || !res.stream) return null;
      const text = await new Response(res.stream).text();
      return {
        data: JSON.parse(text) as StoredRoom,
        etag: res.blob.etag.replace(/^W\//, ""),
      };
    },
    async create(room, data) {
      const { put } = await import("@vercel/blob");
      const res = await put(pathOf(room), JSON.stringify(data), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: false,
      });
      return res.etag;
    },
    async update(room, data, etag) {
      const { put } = await import("@vercel/blob");
      try {
        const res = await put(pathOf(room), JSON.stringify(data), {
          access: "private",
          contentType: "application/json",
          addRandomSuffix: false,
          allowOverwrite: true,
          ifMatch: etag,
        });
        return res.etag;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (
          err?.constructor?.name === "BlobPreconditionFailedError" ||
          /precondition|412|etag|match/i.test(msg)
        ) {
          throw new SyncError("CONFLICT", 409);
        }
        throw err;
      }
    },
    async readPresence(room) {
      const { get } = await import("@vercel/blob");
      try {
        const res = await get(presenceOf(room), {
          access: "private",
          useCache: false,
        });
        if (!res || res.statusCode !== 200 || !res.stream) return [];
        return JSON.parse(await new Response(res.stream).text()) as MemberPresence[];
      } catch {
        return [];
      }
    },
    async writePresence(room, members) {
      const { put } = await import("@vercel/blob");
      await put(presenceOf(room), JSON.stringify(members), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: true,
      });
    },
  };
}

function fsDriver(dir: string): StorageDriver {
  const root = resolve(dir);
  const pathOf = (room: string) => join(root, `${room}.json`);
  const presenceOf = (room: string) => join(root, `${room}.presence.json`);
  const tagOf = (raw: string) =>
    createHash("sha256").update(raw).digest("hex").slice(0, 24);
  return {
    kind: "local-fs",
    async read(room) {
      try {
        const raw = await readFile(pathOf(room), "utf8");
        return { data: JSON.parse(raw) as StoredRoom, etag: tagOf(raw) };
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw e;
      }
    },
    async create(room, data) {
      await mkdir(root, { recursive: true, mode: 0o700 });
      const raw = JSON.stringify(data);
      try {
        await writeFile(pathOf(room), raw, { flag: "wx", mode: 0o600 });
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "EEXIST") {
          throw new SyncError("La sala ya existe.", 409);
        }
        throw e;
      }
      return tagOf(raw);
    },
    async update(room, data, etag) {
      const current = await this.read(room);
      if (!current || current.etag !== etag) {
        throw new SyncError("CONFLICT", 409);
      }
      const raw = JSON.stringify(data);
      const tmp = join(root, `${room}.${randomBytes(6).toString("hex")}.tmp`);
      await writeFile(tmp, raw, { flag: "wx", mode: 0o600 });
      await rename(tmp, pathOf(room));
      return tagOf(raw);
    },
    async readPresence(room) {
      try {
        return JSON.parse(
          await readFile(presenceOf(room), "utf8"),
        ) as MemberPresence[];
      } catch {
        return [];
      }
    },
    async writePresence(room, members) {
      await mkdir(root, { recursive: true, mode: 0o700 });
      const tmp = join(
        root,
        `${room}.p.${randomBytes(6).toString("hex")}.tmp`,
      );
      await writeFile(tmp, JSON.stringify(members), { flag: "wx", mode: 0o600 });
      await rename(tmp, presenceOf(room));
    },
  };
}

export function getDriver(localDir?: string): StorageDriver {
  if (!localDir && process.env.BLOB_READ_WRITE_TOKEN) return blobDriver();
  return fsDriver(localDir || process.env.PILAR_SYNC_DIR || ".pilar/sync");
}

function pruneMembers(members: MemberPresence[], now = Date.now()) {
  return members.filter((m) => now - m.seenAt < 90_000).slice(0, 30);
}

function checkAccess(
  room: StoredRoom,
  token: string,
): "editor" | "viewer" | null {
  const h = hashToken(token);
  if (safeEqualHex(h, room.tokenHash)) return "editor";
  if (safeEqualHex(h, room.viewerTokenHash)) return "viewer";
  return null;
}

function toView(
  room: StoredRoom,
  access: "editor" | "viewer",
  storage: StorageDriver["kind"],
): PublicRoomView {
  return {
    room: room.room,
    version: room.version,
    access,
    updatedAt: room.updatedAt,
    storage,
    file: room.file,
    members: pruneMembers(room.members),
    activity: room.activity,
  };
}

export async function createRoom(
  input: {
    file: unknown;
    author: string;
    role?: z.infer<typeof roleSchema>;
    memberId?: string;
  },
  driver = getDriver(),
) {
  const file = validate(input.file);
  const author = authorSchema.parse(input.author || "Coordinación");
  const role = roleSchema.parse(input.role || "Coordinación");
  const memberId = z
    .string()
    .min(4)
    .max(64)
    .parse(input.memberId || randomBytes(8).toString("hex"));
  const room = makeRoomId();
  const token = randomBytes(24).toString("base64url");
  const viewerToken = randomBytes(24).toString("base64url");
  const nowIso = new Date().toISOString();
  const initialMembers: MemberPresence[] = [
    { id: memberId, name: author, role, page: "/comparar", seenAt: Date.now() },
  ];
  const stored: StoredRoom = {
    room,
    version: 1,
    tokenHash: hashToken(token),
    viewerTokenHash: hashToken(viewerToken),
    createdAt: nowIso,
    updatedAt: nowIso,
    file,
    members: initialMembers,
    activity: [
      {
        version: 1,
        at: nowIso,
        author,
        role,
        summary: `Sala creada para ${file.name}`,
      },
    ],
  };
  await driver.create(room, stored);
  await driver.writePresence(room, initialMembers).catch(() => {});
  return {
    ...toView(stored, "editor", driver.kind),
    token,
    viewerToken,
  };
}

export async function readRoom(
  input: { room: string; token: string; since?: number },
  driver = getDriver(),
) {
  const roomId = roomIdSchema.parse(input.room);
  const token = tokenSchema.parse(input.token);
  const [found, rawMembers] = await Promise.all([
    driver.read(roomId),
    driver.readPresence(roomId),
  ]);
  if (!found) throw new SyncError("Sala no encontrada.", 404);
  const access = checkAccess(found.data, token);
  if (!access) throw new SyncError("Clave de acceso inválida.", 403);
  const members = pruneMembers(
    rawMembers.length ? rawMembers : found.data.members,
  );
  if (input.since !== undefined && input.since === found.data.version) {
    return {
      unchanged: true as const,
      room: roomId,
      version: found.data.version,
      access,
      updatedAt: found.data.updatedAt,
      storage: driver.kind,
      members,
      activity: found.data.activity.slice(0, 15),
    };
  }
  return {
    unchanged: false as const,
    ...toView({ ...found.data, members }, access, driver.kind),
  };
}

export async function pushRoom(
  input: {
    room: string;
    token: string;
    baseVersion: number;
    file: unknown;
    author: string;
    role?: z.infer<typeof roleSchema>;
    summary?: string;
    memberId?: string;
    page?: string;
  },
  driver = getDriver(),
) {
  const roomId = roomIdSchema.parse(input.room);
  const token = tokenSchema.parse(input.token);
  const baseVersion = z.int().positive().parse(input.baseVersion);
  const author = authorSchema.parse(input.author || "Equipo");
  const role = roleSchema.parse(input.role || "Coordinación");
  const summary = z
    .string()
    .trim()
    .min(1)
    .max(200)
    .parse(input.summary || "Actualizó el expediente");
  const nextFile = validate(input.file);
  if (Buffer.byteLength(JSON.stringify(nextFile)) > 4_000_000) {
    throw new SyncError("El expediente supera el límite de 4 MB para sincronización.", 413);
  }
  const found = await driver.read(roomId);
  if (!found) throw new SyncError("Sala no encontrada.", 404);
  const access = checkAccess(found.data, token);
  if (access !== "editor") {
    throw new SyncError("Esta clave es solo de lectura.", 403);
  }
  if (found.data.version !== baseVersion) {
    throw new SyncError(
      `Otra persona guardó la versión ${found.data.version} mientras editabas. Actualiza antes de guardar.`,
      409,
      {
        version: found.data.version,
        updatedAt: found.data.updatedAt,
        file: found.data.file,
        activity: found.data.activity,
      },
    );
  }
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const nextVersion = found.data.version + 1;
  const members = pruneMembers(found.data.members, now).filter(
    (m) => m.id !== input.memberId,
  );
  if (input.memberId) {
    members.unshift({
      id: input.memberId.slice(0, 64),
      name: author,
      role,
      page: (input.page || "/comparar").slice(0, 60),
      seenAt: now,
    });
  }
  const nextStored: StoredRoom = {
    ...found.data,
    version: nextVersion,
    updatedAt: nowIso,
    file: nextFile,
    members,
    activity: [
      { version: nextVersion, at: nowIso, author, role, summary },
      ...found.data.activity,
    ].slice(0, 50),
  };
  try {
    await driver.update(roomId, nextStored, found.etag);
  } catch (err) {
    if (err instanceof SyncError && err.status === 409) {
      const latest = await driver.read(roomId);
      throw new SyncError(
        "Se guardó otro cambio al mismo tiempo. Revisa la versión reciente.",
        409,
        latest
          ? {
              version: latest.data.version,
              updatedAt: latest.data.updatedAt,
              file: latest.data.file,
              activity: latest.data.activity,
            }
          : undefined,
      );
    }
    throw err;
  }
  return toView(nextStored, "editor", driver.kind);
}

export async function heartbeatRoom(
  input: {
    room: string;
    token: string;
    memberId: string;
    author: string;
    role?: z.infer<typeof roleSchema>;
    page?: string;
  },
  driver = getDriver(),
) {
  const roomId = roomIdSchema.parse(input.room);
  const token = tokenSchema.parse(input.token);
  const memberId = z.string().min(4).max(64).parse(input.memberId);
  const author = authorSchema.parse(input.author || "Miembro");
  const role = roleSchema.parse(input.role || "Revisión");
  const page = z.string().max(60).parse(input.page || "/");
  const [found, existing] = await Promise.all([
    driver.read(roomId),
    driver.readPresence(roomId),
  ]);
  if (!found) throw new SyncError("Sala no encontrada.", 404);
  const access = checkAccess(found.data, token);
  if (!access) throw new SyncError("Clave de acceso inválida.", 403);
  const now = Date.now();
  const base = existing.length ? existing : found.data.members;
  const members = [
    { id: memberId, name: author, role, page, seenAt: now },
    ...pruneMembers(base, now).filter((m) => m.id !== memberId),
  ];
  await driver.writePresence(roomId, members).catch(() => {});
  return { room: roomId, version: found.data.version, members };
}

export type PublicCampaignView = {
  room: string;
  version: number;
  updatedAt: string;
  demo: boolean;
  name: string;
  job?: string;
  place: string;
  date: string;
  state: FileCase["state"];
  allocation?: FileCase["allocation"];
  unitCount: number;
  headline: string;
  story: string;
  quorum: number;
  damages: Damage[];
  quotes: Array<{
    id: string;
    name: string;
    total: number;
    materials: number;
    labor: number;
    extra: number;
    days: number;
    selected: boolean;
    pendingCount: number;
    round: number;
  }>;
  funding: {
    cost: number;
    paid: number;
    remaining: number;
    percent: number;
    rate?: number;
    rateSource?: string;
    rateDate?: string;
    collectionAccount?: CollectionAccount;
    pendingPledges: number;
  };
  votes: {
    total: number;
    approved: number;
    observations: number;
    against: number;
    quorum: number;
    recent: Vote[];
  };
  milestones: Milestone[];
};

export function buildPublicCampaignView(
  f: FileCase,
  meta: { room: string; version: number; updatedAt: string },
): PublicCampaignView {
  const { cost, paid, percent } = breakdown(f);
  const votes = f.votes ?? [];
  const quorum =
    f.publicCampaign?.quorum ||
    (f.allocation === "project" ? 5 : Math.max(1, Math.ceil(f.units.length / 2)));
  return {
    room: meta.room,
    version: meta.version,
    updatedAt: meta.updatedAt,
    demo: f.demo,
    name: f.name,
    job: f.job,
    place: f.place,
    date: f.date,
    state: f.state,
    allocation: f.allocation,
    unitCount: f.allocation === "project" ? 0 : f.units.length,
    headline: f.publicCampaign?.headline || f.job || f.name,
    story:
      f.publicCampaign?.story ||
      f.damages[0]?.note ||
      `Proyecto comunitario en ${f.place} con presupuesto verificado y rendición de cuentas abierta.`,
    quorum,
    damages: f.damages,
    quotes: f.quotes.map((q) => {
      const r = inspect(f, q);
      return {
        id: q.id,
        name: q.name,
        total: total(q),
        materials: q.materials,
        labor: q.labor,
        extra: q.extra || 0,
        days: q.days,
        selected: q.id === f.selected,
        pendingCount: r.pending.length,
        round: r.round,
      };
    }),
    funding: {
      cost,
      paid,
      remaining: Math.max(0, cost - paid),
      percent,
      rate: f.rate,
      rateSource: f.rateSource,
      rateDate: f.rateDate,
      collectionAccount: f.collectionAccount,
      pendingPledges: (f.pledges ?? []).filter((p) => p.status === "Pendiente")
        .length,
    },
    votes: {
      total: votes.length,
      approved: votes.filter((v) => v.decision === "Aprueba").length,
      observations: votes.filter((v) => v.decision === "Observación").length,
      against: votes.filter((v) => v.decision === "En contra").length,
      quorum,
      recent: votes.slice(0, 20),
    },
    milestones: f.milestones ?? [],
  };
}

export async function readPublicCampaign(
  room: string,
  driver = getDriver(),
): Promise<PublicCampaignView> {
  const roomId = roomIdSchema.parse(room);
  const found = await driver.read(roomId);
  if (!found || !found.data.file.publicCampaign?.enabled) {
    throw new SyncError(
      "Esta página pública no está habilitada por el equipo de la obra.",
      404,
    );
  }
  return buildPublicCampaignView(found.data.file, {
    room: found.data.room,
    version: found.data.version,
    updatedAt: found.data.updatedAt,
  });
}

const publicVoteSchema = z.object({
  voter: z.string().trim().min(2).max(80),
  unit: z.string().trim().max(40).optional(),
  decision: z.enum(["Aprueba", "Observación", "En contra"]),
  comment: z.string().trim().max(400).optional(),
});

export async function submitPublicVote(
  input: { room: string; vote: unknown },
  driver = getDriver(),
) {
  const roomId = roomIdSchema.parse(input.room);
  const vote = publicVoteSchema.parse(input.vote);
  for (let attempt = 0; attempt < 3; attempt++) {
    const found = await driver.read(roomId);
    if (!found || !found.data.file.publicCampaign?.enabled) {
      throw new SyncError("La página pública de esta obra no está activa.", 404);
    }
    const existing = found.data.file.votes ?? [];
    if (
      existing.some(
        (v) => v.voter.toLowerCase() === vote.voter.toLowerCase(),
      )
    ) {
      throw new SyncError(
        "Ya existe un voto registrado con ese nombre o unidad.",
        409,
      );
    }
    const nextFile = validate({
      ...found.data.file,
      votes: [
        {
          id: crypto.randomUUID(),
          voter: vote.voter,
          ...(vote.unit ? { unit: vote.unit } : {}),
          decision: vote.decision,
          ...(vote.comment ? { comment: vote.comment } : {}),
          date: today(),
        },
        ...existing,
      ],
    });
    const nowIso = new Date().toISOString();
    const nextVersion = found.data.version + 1;
    const nextStored: StoredRoom = {
      ...found.data,
      version: nextVersion,
      updatedAt: nowIso,
      file: nextFile,
      activity: [
        {
          version: nextVersion,
          at: nowIso,
          author: vote.voter,
          role: "Vecino" as const,
          summary: `Registró respaldo: ${vote.decision}`,
        },
        ...found.data.activity,
      ].slice(0, 50),
    };
    try {
      await driver.update(roomId, nextStored, found.etag);
      return buildPublicCampaignView(nextFile, {
        room: roomId,
        version: nextVersion,
        updatedAt: nowIso,
      });
    } catch (err) {
      if (err instanceof SyncError && err.status === 409 && attempt < 2) {
        continue;
      }
      throw err;
    }
  }
  throw new SyncError("No se pudo registrar el voto. Intenta de nuevo.", 409);
}

const publicPledgeSchema = z.object({
  contributor: z.string().trim().min(2).max(80),
  unit: z.string().trim().max(40).optional(),
  cents: z.int().positive().max(10_000_000_000),
  amountBs: z.number().positive().max(1e12).optional(),
  bank: z
    .string()
    .regex(/^0\d{3}$/)
    .optional(),
  ref: z.string().trim().min(3).max(60),
  date: z.iso.date(),
});

export async function submitPublicPledge(
  input: { room: string; pledge: unknown },
  driver = getDriver(),
) {
  const roomId = roomIdSchema.parse(input.room);
  const pledge = publicPledgeSchema.parse(input.pledge);
  for (let attempt = 0; attempt < 3; attempt++) {
    const found = await driver.read(roomId);
    if (!found || !found.data.file.publicCampaign?.enabled) {
      throw new SyncError("La página pública de esta obra no está activa.", 404);
    }
    const existing = found.data.file.pledges ?? [];
    if (existing.some((p) => p.ref === pledge.ref)) {
      throw new SyncError(
        "Esa referencia de aporte ya fue reportada anteriormente.",
        409,
      );
    }
    const nextFile = validate({
      ...found.data.file,
      pledges: [
        {
          id: crypto.randomUUID(),
          contributor: pledge.contributor,
          ...(pledge.unit ? { unit: pledge.unit } : {}),
          cents: pledge.cents,
          ...(pledge.amountBs ? { amountBs: pledge.amountBs } : {}),
          ...(pledge.bank ? { bank: pledge.bank } : {}),
          ref: pledge.ref,
          date: pledge.date,
          status: "Pendiente" as const,
        },
        ...existing,
      ],
    });
    const nowIso = new Date().toISOString();
    const nextVersion = found.data.version + 1;
    const nextStored: StoredRoom = {
      ...found.data,
      version: nextVersion,
      updatedAt: nowIso,
      file: nextFile,
      activity: [
        {
          version: nextVersion,
          at: nowIso,
          author: pledge.contributor,
          role: "Vecino" as const,
          summary: `Reportó aporte pendiente (ref. ${pledge.ref})`,
        },
        ...found.data.activity,
      ].slice(0, 50),
    };
    try {
      await driver.update(roomId, nextStored, found.etag);
      return {
        ok: true,
        campaign: buildPublicCampaignView(nextFile, {
          room: roomId,
          version: nextVersion,
          updatedAt: nowIso,
        }),
      };
    } catch (err) {
      if (err instanceof SyncError && err.status === 409 && attempt < 2) {
        continue;
      }
      throw err;
    }
  }
  throw new SyncError("No se pudo reportar el aporte. Intenta de nuevo.", 409);
}

export async function submitProviderAnswers(
  input: {
    room: string;
    payload: {
      ticket: string;
      kind: number;
      round: number;
      ids: string[];
      answers: Record<string, string>;
    };
  },
  driver = getDriver(),
) {
  const roomId = roomIdSchema.parse(input.room);
  for (let attempt = 0; attempt < 3; attempt++) {
    const found = await driver.read(roomId);
    if (!found) throw new SyncError("Sala no encontrada.", 404);
    const quote = found.data.file.quotes.find(
      (q) => q.ticket === input.payload.ticket,
    );
    if (!quote) {
      throw new SyncError(
        "Este enlace de proveedor ya no corresponde a la ronda vigente.",
        409,
      );
    }
    const updatedFile = receive(
      found.data.file,
      quote,
      JSON.stringify({ ...input.payload, room: roomId }),
    );
    const nowIso = new Date().toISOString();
    const nextVersion = found.data.version + 1;
    const count = Object.keys(input.payload.answers).length;
    const nextStored: StoredRoom = {
      ...found.data,
      version: nextVersion,
      updatedAt: nowIso,
      file: updatedFile,
      activity: [
        {
          version: nextVersion,
          at: nowIso,
          author: quote.name,
          role: "Proveedor" as const,
          summary: `Envió ${count} ${count === 1 ? "respuesta" : "respuestas"} (Ronda ${input.payload.round})`,
        },
        ...found.data.activity,
      ].slice(0, 50),
    };
    try {
      await driver.update(roomId, nextStored, found.etag);
      return {
        ok: true,
        room: roomId,
        version: nextVersion,
        provider: quote.name,
        recorded: count,
      };
    } catch (err) {
      if (err instanceof SyncError && err.status === 409 && attempt < 2) {
        continue;
      }
      throw err;
    }
  }
  throw new SyncError("No se pudo registrar la respuesta. Intenta de nuevo.", 409);
}
