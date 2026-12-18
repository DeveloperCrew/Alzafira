import { tableMenu } from "../../lib/table-store";
import TableSession from "../../components/table-order/TableSession";
import "../../styles/table-menu.css";

export const metadata = {
  title: "Al Zafira · Table menu",
  description: "Browse the menu and order from your table.",
};

type OrderPageProps = {
  searchParams: Promise<{ k?: string | string[]; t?: string | string[] }>;
};

export default async function OrderPage({ searchParams }: OrderPageProps) {
  const { k, t } = await searchParams;
  const topic = typeof k === "string" ? k : "";
  const table = typeof t === "string" ? t : "";
  const initial = topic && table ? await tableMenu(topic, table) : null;

  return (
    <TableSession
      key={JSON.stringify([topic, table])}
      topic={topic}
      table={table}
      initialMenu={initial?.data}
      initialEtag={initial?.etag}
      initialError={initial?.error}
    />
  );
}
