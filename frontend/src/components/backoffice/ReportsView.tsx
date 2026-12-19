import { Panel, Table } from "../ui/feedback";
import type { Report } from "../../lib/types";
import { money } from "../../lib/utils";

export function MetricCards({ report }: { report: Report }) {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[
    ["Awaiting confirmation", report.awaitingConfirmation], ["Sales today", money(report.dailySales)], ["Weekly sales", money(report.weeklySales)], ["Low stock variants", report.lowStockCount]
  ].map(([label,value]) => <Panel key={label}><p className="text-sm text-stone-500">{label}</p><p className="text-2xl font-bold text-wine">{value}</p></Panel>)}</div>;
}
function Bars({ title, values, currency = false }: { title: string; values: { name: string; total: number }[]; currency?: boolean }) {
  const max = Math.max(1, ...values.map(v => v.total));
  return <Panel title={title}>{values.length ? values.map(v => <div key={v.name}><div className="flex justify-between text-sm"><span>{v.name.replace(/([a-z])([A-Z])/g, "$1 $2")}</span><b>{currency ? money(v.total) : v.total}</b></div><div className="mt-2 h-2 rounded bg-cream"><div className="h-full rounded bg-wine" style={{ width: `${v.total / max * 100}%` }}/></div></div>) : <p className="text-sm text-stone-500">No completed sales recorded.</p>}</Panel>;
}
export function ReportsView({ report }: { report: Report }) {
  return <div className="space-y-5"><MetricCards report={report}/><div className="grid gap-5 lg:grid-cols-2">
    <Bars title="Orders by status" values={report.ordersByStatus.map(x => ({ name: x.name, total: x.count }))}/>
    <Bars title="Sales by category (PKR)" values={report.categorySales} currency/>
    <Bars title="Top 10 best sellers" values={report.bestSellers.map(x => ({ name: x.name, total: x.quantity }))}/>
    <Panel title="Order performance"><p className="text-2xl font-bold text-wine">{report.confirmationPercent.toFixed(1)}% confirmed</p><p className="text-sm">Confirmed: {report.confirmed} · Cancelled: {report.cancelled}</p><Table columns={["Processing stage", "Average hours"]} rows={report.durations.map(d => [d.stage, d.averageHours])}/></Panel>
  </div></div>;
}
