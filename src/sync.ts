import type { FileCase } from "./model.ts";

export type SyncRole = "Coordinación" | "Revisión" | "Vecino";

export type MemberPresence = {
  id: string;
  name: string;
  role: SyncRole | "Proveedor";
  page: string;
  seenAt: number;
};

export type ActivityEntry = {
  version: number;
  at: string;
  author: string;
  role: SyncRole | "Proveedor";
  summary: string;
};

export type RoomBinding = {
  room: string;
  token: string;
  viewerToken?: string;
  version: number;
  access: "editor" | "viewer";
  updatedAt: string;
  storage: "vercel-blob" | "local-fs";
};

export type SyncProfile = {
  memberId: string;
  name: string;
  role: SyncRole;
};

export type SyncConflict = {
  message: string;
  latest: {
    version: number;
    updatedAt: string;
    file: FileCase;
    activity: ActivityEntry[];
  };
};

const bindingsKey = "pilar-sync-links-v1";
const profileKey = "pilar-sync-profile-v1";

export function loadBindings(): Record<string, RoomBinding> {
  try {
    return JSON.parse(localStorage.getItem(bindingsKey) || "{}") || {};
  } catch {
    return {};
  }
}

export function saveBindings(map: Record<string, RoomBinding>) {
  try {
    localStorage.setItem(bindingsKey, JSON.stringify(map));
  } catch {
    /* ignore quota errors */
  }
}

export function loadProfile(): SyncProfile {
  try {
    const raw = JSON.parse(localStorage.getItem(profileKey) || "null");
    if (raw?.memberId && raw?.name && raw?.role) return raw;
  } catch {
    /* fallback below */
  }
  const fresh: SyncProfile = {
    memberId: crypto.randomUUID().replaceAll("-", "").slice(0, 16),
    name: "Equipo de obra",
    role: "Coordinación",
  };
  saveProfile(fresh);
  return fresh;
}

export function saveProfile(profile: SyncProfile) {
  try {
    localStorage.setItem(profileKey, JSON.stringify(profile));
  } catch {
    /* ignore */
  }
}

export function roomLink(room: string, token: string, route = "/comparar") {
  return `${location.origin}${route}?sala=${encodeURIComponent(room)}#k=${encodeURIComponent(token)}`;
}

export function parseInviteInput(
  rawRoomOrUrl: string,
  rawToken?: string,
): { room: string; token: string } {
  const input = rawRoomOrUrl.trim();
  if (/^https?:\/\//i.test(input) || input.includes("sala=")) {
    const u = new URL(input, location.origin);
    const room = (u.searchParams.get("sala") || "").trim().toUpperCase();
    const hashParams = new URLSearchParams(u.hash.replace(/^#/, ""));
    const token = (hashParams.get("k") || u.searchParams.get("k") || rawToken || "").trim();
    if (!room || !token) throw Error("El enlace de sala está incompleto.");
    return { room, token };
  }
  const room = input.toUpperCase();
  const token = (rawToken || "").trim();
  if (!/^PIL-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(room))
    throw Error("Usa un código de sala válido, por ejemplo PIL-ABCD-1234.");
  if (token.length < 16)
    throw Error("Ingresa la clave de acceso de la sala.");
  return { room, token };
}

export function readUrlJoin(): { room: string; token: string } | null {
  try {
    const params = new URLSearchParams(location.search);
    const room = (params.get("sala") || "").trim().toUpperCase();
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
    const token = (hashParams.get("k") || "").trim();
    if (!room || !token) return null;
    if (!/^PIL-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(room)) return null;
    return { room, token };
  } catch {
    return null;
  }
}

export async function apiCreateRoom(file: FileCase, profile: SyncProfile) {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "create",
      file,
      author: profile.name,
      role: profile.role,
      memberId: profile.memberId,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo crear la sala.");
  return data as RoomBinding & {
    file: FileCase;
    members: MemberPresence[];
    activity: ActivityEntry[];
  };
}

export async function apiFetchRoom(
  room: string,
  token: string,
  since?: number,
) {
  const qs = new URLSearchParams({ room });
  if (since !== undefined) qs.set("since", String(since));
  const res = await fetch(`/api/sync?${qs.toString()}`, {
    headers: { "X-Pilar-Token": token },
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo consultar la sala.");
  return data as
    | {
        unchanged: true;
        room: string;
        version: number;
        access: "editor" | "viewer";
        updatedAt: string;
        storage: "vercel-blob" | "local-fs";
        members: MemberPresence[];
        activity: ActivityEntry[];
      }
    | {
        unchanged: false;
        room: string;
        version: number;
        access: "editor" | "viewer";
        updatedAt: string;
        storage: "vercel-blob" | "local-fs";
        file: FileCase;
        members: MemberPresence[];
        activity: ActivityEntry[];
      };
}

export async function apiPushRoom(args: {
  binding: RoomBinding;
  file: FileCase;
  profile: SyncProfile;
  summary: string;
  page: string;
}) {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Pilar-Token": args.binding.token,
    },
    body: JSON.stringify({
      action: "push",
      room: args.binding.room,
      baseVersion: args.binding.version,
      file: args.file,
      author: args.profile.name,
      role: args.profile.role,
      summary: args.summary,
      memberId: args.profile.memberId,
      page: args.page,
    }),
  });
  const data = await res.json();
  if (res.status === 409 && data.latest) {
    const err = new Error(data.error || "Conflicto de versión.") as Error & {
      conflict?: SyncConflict;
    };
    err.conflict = { message: data.error, latest: data.latest };
    throw err;
  }
  if (!res.ok) throw Error(data.error || "No se pudo sincronizar el cambio.");
  return data as {
    room: string;
    version: number;
    access: "editor" | "viewer";
    updatedAt: string;
    storage: "vercel-blob" | "local-fs";
    file: FileCase;
    members: MemberPresence[];
    activity: ActivityEntry[];
  };
}

export async function apiHeartbeat(args: {
  binding: RoomBinding;
  profile: SyncProfile;
  page: string;
}) {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Pilar-Token": args.binding.token,
    },
    body: JSON.stringify({
      action: "heartbeat",
      room: args.binding.room,
      memberId: args.profile.memberId,
      author: args.profile.name,
      role: args.profile.role,
      page: args.page,
    }),
  });
  if (!res.ok) return null;
  return (await res.json()) as {
    room: string;
    version: number;
    members: MemberPresence[];
  };
}

export async function apiProviderSubmit(
  room: string,
  payload: {
    ticket: string;
    kind: number;
    round: number;
    ids: string[];
    answers: Record<string, string>;
  },
) {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "provider_submit", room, payload }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudieron enviar las respuestas.");
  return data as {
    ok: true;
    room: string;
    version: number;
    provider: string;
    recorded: number;
  };
}

export async function apiFetchPublicCampaign(room: string) {
  const res = await fetch(
    `/api/sync?room=${encodeURIComponent(room)}&public=1`,
    { cache: "no-store" },
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo abrir la página pública.");
  return data as import("../server/sync-store.ts").PublicCampaignView;
}

export async function apiSubmitPublicVote(
  room: string,
  vote: {
    voter: string;
    unit?: string;
    decision: "Aprueba" | "Observación" | "En contra";
    comment?: string;
  },
) {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "public_vote", room, vote }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo registrar el respaldo.");
  return data as import("../server/sync-store.ts").PublicCampaignView;
}

export async function apiSubmitPublicPledge(
  room: string,
  pledge: {
    contributor: string;
    unit?: string;
    cents: number;
    amountBs?: number;
    bank?: string;
    ref: string;
    date: string;
  },
) {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "public_pledge", room, pledge }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo reportar el aporte.");
  return data as {
    ok: true;
    campaign: import("../server/sync-store.ts").PublicCampaignView;
  };
}
