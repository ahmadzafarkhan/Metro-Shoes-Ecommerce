import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "./button";
import { Card } from "./card";
import { Input } from "./input";

export function useLoad<T>(loader: () => Promise<T>, key = "") {
  const latest = useRef(loader);
  latest.current = loader;
  const [data, setData] = useState<T>();
  const [dataKey, setDataKey] = useState(key);
  const [settledKey, setSettledKey] = useState(key);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    latest.current().then(value => { if (active) { setData(value); setDataKey(key); } })
      .catch(e => { if (active) setError(errorMessage(e)); })
      .finally(() => { if (active) { setLoading(false); setSettledKey(key); } });
    return () => { active = false; };
  }, [key, version]);
  return { data: dataKey===key?data:undefined, setData, error: settledKey===key?error:"", loading: loading||settledKey!==key, reload: () => setVersion(v => v + 1) };
}
export const errorMessage = (e: unknown) => e instanceof Error ? e.message : "Something went wrong.";
export function useAction(reload?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const run = async (action: () => Promise<unknown>, success = "Changes saved.") => {
    if (busy) return false;
    setBusy(true); setError(""); setMessage("");
    try { await action(); setMessage(success); reload?.(); return true; }
    catch (e) { setError(errorMessage(e)); return false; }
    finally { setBusy(false); }
  };
  return { run, busy, error, message };
}
export function Notice({ error, message, retry }: { error?: string; message?: string; retry?: () => void }) {
  if (!error && !message) return null;
  return <div role={error ? "alert" : "status"} className={`rounded border p-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-wine" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
    {error || message}{retry && <button onClick={retry} className="ml-3 font-semibold underline">Try again</button>}
  </div>;
}
export function LoadState({ loading, error, retry }: { loading: boolean; error: string; retry: () => void }) {
  return loading ? <p className="py-12 text-center text-stone-500">Loading…</p> : <Notice error={error || "No data is available."} retry={retry}/>;
}
export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl md:text-4xl">{title}</h1>{subtitle && <p className="mt-2 text-sm text-stone-600">{subtitle}</p>}</div>{action}</div>;
}
export function Panel({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return <Card className={`space-y-4 p-5 ${className}`}>{title && <h2 className="text-2xl">{title}</h2>}{children}</Card>;
}
export function LabelInput({ label, value, change, type = "text", required = true, min, step }: { label: string; value: string | number; change: (s: string) => void; type?: string; required?: boolean; min?: number; step?: string }) {
  return <label className="block text-sm font-medium">{label}<Input className="mt-1" type={type} value={value} onChange={e => change(e.target.value)} required={required} min={min} step={step}/></label>;
}
export function SelectField({ label, value, change, options }: { label: string; value: string | number; change: (s: string) => void; options: (string | { value: string | number; label: string })[] }) {
  return <label className="block text-sm font-medium">{label}<select className="mt-1 h-10 w-full rounded border bg-white px-3 text-sm" value={value} onChange={e => change(e.target.value)}>{options.map(o => typeof o === "string" ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}
export const humanize = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2");
export function Status({ value }: { value: string }) {
  const tone = /Cancelled|NotDelivered|Out of stock|Inactive/i.test(value) ? "bg-rose-100 text-wine" : /Awaiting|Requested|Low|Pending/i.test(value) ? "bg-amber-100 text-amber-800" : /Delivered|Confirmed|Paid|Active|Refunded/i.test(value) ? "bg-emerald-100 text-emerald-800" : "bg-blue-100 text-blue-800";
  return <span className={`inline-block rounded px-2 py-1 text-xs font-medium ${tone}`}>{humanize(value)}</span>;
}
export function Table({ columns, rows, empty = "No records found." }: { columns: string[]; rows: ReactNode[][]; empty?: string }) {
  return <div className="overflow-x-auto rounded border bg-white"><table className="w-full text-left text-sm"><thead className="bg-cream text-xs uppercase text-stone-600"><tr>{columns.map(c => <th key={c} className="whitespace-nowrap px-3 py-3">{c}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td className="px-3 py-3 align-top" key={j}>{c}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="p-6 text-center text-stone-500">{empty}</p>}</div>;
}
export function EmptyState({ title, message, link, linkText }: { title: string; message: string; link?: string; linkText?: string }) {
  return <Panel className="mx-auto max-w-xl text-center"><h1 className="text-3xl">{title}</h1><p className="text-stone-600">{message}</p>{link && <Button asChild><Link to={link}>{linkText || "Continue"}</Link></Button>}</Panel>;
}
