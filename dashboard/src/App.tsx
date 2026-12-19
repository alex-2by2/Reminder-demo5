import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownLeft, ArrowUpRight, ChevronRight, CreditCard, Gauge,
  LayoutDashboard, Menu, Search, Sparkles, TrendingUp, Wallet, X,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { Badge, Button, Card, Input } from "./components/ui";

const trend = [
  { month: "Jan", income: 24500, expenses: 15100 },
  { month: "Feb", income: 27800, expenses: 16400 },
  { month: "Mar", income: 26200, expenses: 15800 },
  { month: "Apr", income: 32600, expenses: 18100 },
  { month: "May", income: 30500, expenses: 17400 },
  { month: "Jun", income: 35800, expenses: 19200 },
  { month: "Jul", income: 34200, expenses: 18800 },
  { month: "Aug", income: 39600, expenses: 20500 },
  { month: "Sep", income: 37100, expenses: 19400 },
  { month: "Oct", income: 42800, expenses: 21800 },
  { month: "Nov", income: 45100, expenses: 22900 },
  { month: "Dec", income: 48600, expenses: 24100 },
];

const spend = [
  { name: "Operations", value: 38, color: "#8b72dc" },
  { name: "Marketing", value: 27, color: "#ee9fba" },
  { name: "Payroll", value: 22, color: "#9bb7dc" },
  { name: "Other", value: 13, color: "#c8c5d7" },
];

const transactions = [
  { name: "Northstar Studio", type: "Design services", date: "Today, 10:42 AM", amount: "₹48,500", status: "Completed", initials: "NS", color: "bg-violet-100 text-violet-700" },
  { name: "Cloud hosting", type: "Software & tools", date: "Today, 09:18 AM", amount: "−₹8,240", status: "Processing", initials: "CH", color: "bg-sky-100 text-sky-700" },
  { name: "Aarav Mehta", type: "Client payment", date: "Yesterday", amount: "₹1,24,000", status: "Completed", initials: "AM", color: "bg-rose-100 text-rose-700" },
  { name: "Office supplies", type: "Operations", date: "Yesterday", amount: "−₹3,680", status: "Completed", initials: "OS", color: "bg-amber-100 text-amber-700" },
];

const navigation = [
  { label: "Overview", icon: LayoutDashboard, target: "overview" },
  { label: "Analytics", icon: Activity, target: "analytics" },
  { label: "Transactions", icon: ArrowDownLeft, target: "transactions" },
];

function MetricCard({ title, amount, change, note, icon: Icon, tint }: {
  title: string; amount: string; change: string; note: string;
  icon: typeof Wallet; tint: string;
}) {
  return (
    <Card className="metric-card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-3 text-[clamp(1.55rem,2.4vw,2rem)] font-semibold tracking-tight text-slate-900">{amount}</p>
        </div>
        <span className={`grid size-11 place-items-center rounded-2xl ${tint}`}><Icon size={19} /></span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><TrendingUp size={13} />{change}</span>
        <span className="text-slate-400">{note}</span>
      </div>
    </Card>
  );
}

function App() {
  const [active, setActive] = useState("Overview");
  const [period, setPeriod] = useState("12 months");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  const visibleTransactions = useMemo(
    () => transactions.filter((item) => `${item.name} ${item.type} ${item.status}`.toLowerCase().includes(search.toLowerCase())),
    [search],
  );

  return (
    <main className="min-h-screen text-slate-800">
      <div className="dashboard-shell mx-auto flex min-h-screen max-w-[1600px] gap-5 p-3 sm:p-5 lg:p-7">
        <aside id="dashboard-sidebar" className={`sidebar glass-card fixed inset-y-3 left-3 z-40 flex w-[258px] flex-col p-5 transition-transform duration-300 lg:sticky lg:top-7 lg:inset-y-auto lg:left-auto lg:h-[calc(100vh-3.5rem)] lg:translate-x-0 ${menuOpen ? "translate-x-0 visible" : "-translate-x-[115%] invisible lg:visible"}`}>
          <div className="mb-9 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="brand-mark grid size-10 place-items-center rounded-2xl text-white"><Sparkles size={20} /></div>
              <div><p className="text-[15px] font-bold tracking-tight text-slate-900">easy life</p><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-slate-400">business suite</p></div>
            </div>
            <Button size="icon" variant="ghost" className="lg:hidden" aria-label="Close menu" onClick={() => setMenuOpen(false)}><X size={18} /></Button>
          </div>
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Workspace</p>
          <nav className="space-y-1" aria-label="Main navigation">
            {navigation.map(({ label, icon: Icon, target }) => (
              <button key={label} type="button" aria-current={active === label ? "page" : undefined} onClick={() => { setActive(label); setMenuOpen(false); document.getElementById(target)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }} className={`nav-link flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${active === label ? "nav-link-active" : "text-slate-500 hover:bg-white/65 hover:text-slate-800"}`}>
                <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="mt-auto rounded-2xl border border-white/80 bg-gradient-to-br from-violet-100/90 to-rose-100/70 p-4">
            <p className="text-sm font-semibold text-slate-800">Dashboard preview</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">Illustrative figures only. This preview is not connected to your live records.</p>
          </div>
          <div className="mt-5 flex items-center gap-3 border-t border-white/70 pt-5">
            <div className="grid size-10 place-items-center rounded-full bg-slate-800 text-xs font-bold text-white">EL</div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">Demo workspace</p><p className="text-xs text-slate-400">Preview mode</p></div>
          </div>
        </aside>

        {menuOpen && <button type="button" className="fixed inset-0 z-30 bg-slate-900/20 backdrop-blur-sm lg:hidden" aria-label="Close navigation overlay" onClick={() => setMenuOpen(false)} />}

        <section className="min-w-0 flex-1">
          <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Button size="icon" variant="secondary" className="lg:hidden" aria-label="Open menu" aria-expanded={menuOpen} aria-controls="dashboard-sidebar" onClick={() => setMenuOpen(true)}><Menu size={18} /></Button>
              <div><div className="mb-1 flex items-center gap-2 text-xs text-slate-400"><span>Workspace</span><ChevronRight size={12} /><span className="text-slate-600">{active}</span></div><h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{active}</h1><p className="mt-1 text-sm text-slate-500">Illustrative dashboard preview · not connected to live business records.</p></div>
            </div>
            <div className="w-full sm:w-auto">
              <div className="relative w-full sm:w-52"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search sample transactions..." className="pl-9" aria-label="Search sample transactions" /></div>
            </div>
          </header>

          <div id="overview" className="mb-5 flex scroll-mt-6 flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-sm font-semibold text-slate-700">Financial overview</h2><p className="mt-0.5 text-xs text-slate-400">Sample figures for visual preview only</p></div>
            <Badge tone="purple">Sample data</Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard title="Total balance" amount="₹24,86,500" change="+12.8%" note="vs. last month" icon={Wallet} tint="bg-violet-100 text-violet-700" />
            <MetricCard title="Total income" amount="₹8,42,000" change="+8.2%" note="vs. last month" icon={ArrowDownLeft} tint="bg-emerald-100 text-emerald-700" />
            <MetricCard title="Total expenses" amount="₹3,18,450" change="+4.6%" note="vs. last month" icon={CreditCard} tint="bg-rose-100 text-rose-700" />
            <MetricCard title="Net profit" amount="₹5,23,550" change="+16.4%" note="vs. last month" icon={TrendingUp} tint="bg-sky-100 text-sky-700" />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,.85fr)]">
            <Card id="analytics" className="scroll-mt-6 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="font-semibold text-slate-800">Cash flow</h3><p className="mt-1 text-xs text-slate-400">Income vs expenses over time</p></div>
                <div className="flex rounded-xl bg-slate-100/70 p-1">{["3 months", "6 months", "12 months"].map((item) => <button key={item} type="button" aria-pressed={period === item} onClick={() => setPeriod(item)} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${period === item ? "bg-white text-violet-700 shadow-sm" : "text-slate-400 hover:text-slate-700"}`}>{item}</button>)}</div>
              </div>
              <div className="mt-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs text-slate-400">Net cash flow</p><p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">₹5,23,550 <span className="align-middle text-xs font-semibold text-emerald-600">↗ 16.4%</span></p></div><div className="flex gap-4 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-violet-500" />Income</span><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-rose-300" />Expenses</span></div></div>
              <div className="mt-3 h-[245px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={period === "3 months" ? trend.slice(-3) : period === "6 months" ? trend.slice(-6) : trend} margin={{ top: 12, right: 5, left: -20, bottom: 0 }}>
                    <defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8b72dc" stopOpacity={0.25} /><stop offset="100%" stopColor="#8b72dc" stopOpacity={0.01} /></linearGradient><linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ee9fba" stopOpacity={0.2} /><stop offset="100%" stopColor="#ee9fba" stopOpacity={0.01} /></linearGradient></defs>
                    <CartesianGrid stroke="#e9e6f0" strokeDasharray="3 5" vertical={false} />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#9b98a9", fontSize: 11 }} dy={9} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: "#9b98a9", fontSize: 10 }} tickFormatter={(value) => `₹${Number(value) / 1000}k`} />
                    <Tooltip contentStyle={{ border: "1px solid #eeeaf5", borderRadius: 14, boxShadow: "0 8px 24px #37304a12", fontSize: 12 }} formatter={(value) => [`₹${Number(value).toLocaleString("en-IN")}`, ""]} />
                    <Area type="monotone" dataKey="income" stroke="#8065d2" strokeWidth={2.5} fill="url(#incomeFill)" />
                    <Area type="monotone" dataKey="expenses" stroke="#e99bb7" strokeWidth={2.5} fill="url(#expenseFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between"><div><h3 className="font-semibold text-slate-800">Expense breakdown</h3><p className="mt-1 text-xs text-slate-400">Sample category split</p></div></div>
              <div className="relative mx-auto mt-3 h-[190px] max-w-[240px]">
                <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={spend} dataKey="value" nameKey="name" innerRadius={62} outerRadius={86} paddingAngle={4} stroke="none">{spend.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip formatter={(value) => [`${Number(value)}%`, "Share"]} contentStyle={{ border: "1px solid #eeeaf5", borderRadius: 12, fontSize: 12 }} /></PieChart></ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[11px] text-slate-400">Total spent</span><strong className="mt-1 text-xl text-slate-800">₹3.18L</strong></div>
              </div>
              <div className="mt-2 space-y-3">{spend.map((item) => <div key={item.name} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2 text-slate-500"><i className="size-2.5 rounded-full" style={{ background: item.color }} />{item.name}</span><span className="font-semibold text-slate-700">{item.value}%</span></div>)}</div>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,.85fr)]">
            <Card id="transactions" className="scroll-mt-6 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6"><div><h3 className="font-semibold text-slate-800">Sample transactions</h3><p className="mt-1 text-xs text-slate-400">Illustrative entries, not actual account activity</p></div><div className="flex gap-2"><Button variant="ghost" size="sm" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show less" : "View all"}<ArrowUpRight size={13} /></Button></div></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left"><thead><tr className="border-y border-white/80 bg-white/25 text-[10px] font-bold uppercase tracking-[.12em] text-slate-400"><th className="px-6 py-3">Name</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th></tr></thead><tbody>{(showAll ? visibleTransactions : visibleTransactions.slice(0, 4)).map((item) => <tr key={item.name} className="border-b border-white/65 last:border-0"><td className="px-6 py-3.5"><div className="flex items-center gap-3"><span className={`grid size-9 shrink-0 place-items-center rounded-xl text-[10px] font-bold ${item.color}`}>{item.initials}</span><div><p className="text-xs font-semibold text-slate-700">{item.name}</p><p className="mt-0.5 text-[10px] text-slate-400">{item.type}</p></div></div></td><td className="px-4 py-3.5 text-xs text-slate-400">{item.date}</td><td className={`px-4 py-3.5 text-xs font-semibold ${item.amount.startsWith("−") ? "text-slate-700" : "text-emerald-700"}`}>{item.amount}</td><td className="px-4 py-3.5"><Badge tone={item.status === "Completed" ? "green" : "purple"}>{item.status}</Badge></td></tr>)}</tbody></table>{visibleTransactions.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No matching transactions found.</p>}</div>
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between"><div><h3 className="font-semibold text-slate-800">Explore dashboard</h3><p className="mt-1 text-xs text-slate-400">Jump to a preview section</p></div><Badge tone="purple">3 sections</Badge></div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {[
                  { label: "Cash flow", icon: Activity, color: "bg-violet-100 text-violet-700", target: "analytics" },
                  { label: "Transactions", icon: ArrowDownLeft, color: "bg-rose-100 text-rose-700", target: "transactions" },
                  { label: "Overview", icon: Gauge, color: "bg-sky-100 text-sky-700", target: "overview" },
                ].map(({ label, icon: Icon, color, target }) => <button key={label} type="button" onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })} className="group rounded-2xl border border-white/90 bg-white/45 p-4 text-left transition hover:-translate-y-0.5 hover:bg-white/85 hover:shadow-lg hover:shadow-violet-900/5"><span className={`mb-3 grid size-9 place-items-center rounded-xl ${color}`}><Icon size={17} /></span><span className="block text-xs font-semibold text-slate-700">{label}</span><span className="mt-1 block text-[10px] text-slate-400">View section <ArrowUpRight size={11} className="ml-1 inline" /></span></button>)}
              </div>
              <div className="mt-4 rounded-2xl border border-violet-100/80 bg-gradient-to-r from-violet-50/90 to-rose-50/80 p-4"><div className="flex items-center gap-2 text-violet-700"><Sparkles size={15} /><span className="text-xs font-semibold">Sample insight</span></div><p className="mt-2 text-xs leading-5 text-slate-600">Your net profit is trending upward. Keep an eye on operating costs to maintain momentum.</p></div>
            </Card>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pb-3 pt-6 text-[10px] text-slate-400"><span>Easy Life Tools · Dashboard design preview</span><span>Sample figures only · No live data connection</span></footer>
        </section>
      </div>
    </main>
  );
}

export default App;
