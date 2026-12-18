"use client";

import { useEffect, useState } from "react";
import type { TableMenu } from "../../lib/menu";
import { CartProvider } from "./CartContext";
import MenuPage from "./MenuPage";

type SessionProps = {
  topic: string;
  table: string;
  initialMenu?: TableMenu;
  initialEtag?: string;
  initialError?: string;
};

export default function TableSession({ topic, table, initialMenu, initialEtag, initialError }: SessionProps) {
  const [menu, setMenu] = useState(initialMenu);
  const [error, setError] = useState(initialError || "Scan the QR code on your table to open the menu.");

  useEffect(() => {
    if (menu) document.title = menu.name + " · " + menu.table;
  }, [menu]);

  useEffect(() => {
    if (!topic || !table) return;
    const controller = new AbortController();
    let etag = initialEtag;
    let timer: number;
    const load = async () => {
      try {
        const query = new URLSearchParams({ k: topic, t: table });
        const response = await fetch("/api/table?" + query, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
          headers: etag ? { "If-None-Match": etag } : {},
        });
        if (response.status === 304) return;
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) {
          if (response.status === 404) {
            etag = undefined;
            setMenu(undefined);
          }
          setError(data.error || "Menu unavailable.");
          return;
        }
        etag = response.headers.get("etag") || undefined;
        setMenu(data);
      } catch {
        if (!controller.signal.aborted) setError("Unable to reach the restaurant. Please retry.");
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(load, 4500);
      }
    };
    timer = window.setTimeout(load, initialEtag ? 4500 : 1000);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [topic, table, initialEtag]);

  if (!menu) return (
    <main className="app">
      <header className="hero"><h1>Al Zafira</h1></header>
      <div className="welcome" role="status">
        <strong>{error}</strong>
        {topic && table && <button className="waiter-link" onClick={() => location.reload()}>Retry</button>}
      </div>
    </main>
  );
  return <CartProvider menu={menu}><MenuPage /></CartProvider>;
}
