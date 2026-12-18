import type { TableMenu } from "./menu";

export type Progress = {
  st: "pending" | "received" | "accepted" | "preparing" | "ready" | "served" | "cancelled" | "rejected";
  no?: string;
  msg?: string;
  paid?: boolean;
};

export function reference() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte =>
    byte.toString(16).padStart(2, "0")).join("");
}

export async function progress(topic: string, ref: string): Promise<Progress> {
  const query = new URLSearchParams({ k: topic, ref });
  const response = await fetch("/api/table?" + query, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error("Could not check order status.");
  return response.json();
}

export async function send(menu: TableMenu, ref: string, payload: object): Promise<Progress> {
  const response = await fetch("/api/table", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, topic: menu.topic, tb: menu.tableId, ref }),
    signal: AbortSignal.timeout(8000),
  });
  let status = await response.json();
  if (!response.ok) throw new Error(status.error);
  while (status.st === "pending") {
    await new Promise(resolve => setTimeout(resolve, 650));
    status = await progress(menu.topic, ref);
  }
  return status;
}
