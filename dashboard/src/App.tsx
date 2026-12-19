import { useMemo, useState } from "react";
import {
  Activity, ArrowDownLeft, ArrowDownRight, ArrowUpRight, Bell, BriefcaseBusiness,
  CalendarDays, ChevronDown, ChevronRight, CircleHelp, CreditCard,
  Download, Ellipsis, FileText, Filter, Gauge, LayoutDashboard, Menu, Plus, Search,
  Settings2, ShieldCheck, Sparkles, TrendingUp, Wallet, X,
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
  { label: "Overview", icon: LayoutDashboard },
  { label: "Transactions", icon: ArrowDownLeft },
  { label: "Accounts", icon: Wallet },
  { label: "Analytics", icon: Activity },
  { label: "Invoices", icon: FileText },
  { label: "Business", icon: BriefcaseBusiness },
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
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const visibleTransactions = useMemo(
    () => transactions.filter((item) => `${item.name} ${item.type} ${item.status}`.toLowerCase().includes(search.toLowerCase())),
    [search],
  );

  return (
    <main className="min-h-screen text-slate-800">
      <div className="dashboard-shell mx-auto flex min-h-screen max-w-[1600px] gap-5 p-3 sm:p-5 lg:p-7">
        <aside className={`sidebar glass-card fixed inset-y-3 left-3 z-40 flex w-[258px] flex-col p-5 transition-transform duration-300 lg:sticky lg:top-7 lg:inset-y-auto lg:left-auto lg:h-[calc(100vh-3.5rem)] lg:translate-x-0 ${menuOpen ? "translate-x-0" : "-translate-x-[115%]"}`}>
          <div className="mb-9 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="brand-mark grid size-10 place-items-center rounded-2xl text-white"><Sparkles size={20} /></div>
              <div><p className="text-[15px] font-bold tracking-tight text-slate-900">easy life</p><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-slate-400">business suite</p></div>
            </div>
            <Button size="icon" variant="ghost" className="lg:hidden" aria-label="Close menu" onClick={() => setMenuOpen(false)}><X size={18} /></Button>
          </div>
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Workspace</p>
          <nav className="space-y-1" aria-label="Main navigation">
            {navigation.map(({ label, icon: Icon }) => (
              <button key={label} onClick={() => { setActive(label); setMenuOpen(false); }} className={`nav-link flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${active === label ? "nav-link-active" : "text-slate-500 hover:bg-white/65 hover:text-slate-800"}`}>
                <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === "Invoices" && <span className="ml-auto rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">4</span>}
              </button>
            ))}
          </nav>
          <div className="my-7 border-t border-white/70" />
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Preferences</p>
          <button className="nav-link flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-slate-500 hover:bg-white/65"><Settings2 size={18} />Settings</button>
          <button className="nav-link flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-slate-500 hover:bg-white/65"><CircleHelp size={18} />Help center</button>
          <div className="mt-auto rounded-2xl border border-white/80 bg-gradient-to-br from-violet-100/90 to-rose-100/70 p-4">
            <div className="mb-3 flex size-9 items-center justify-center rounded-xl bg-white/80 text-violet-700"><ShieldCheck size={18} /></div>
            <p className="text-sm font-semibold text-slate-800">Your workspace is secure</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">All systems are operating normally.</p>
            <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-emerald-700"><span className="size-1.5 rounded-full bg-emerald-500" />Protection active</div>
          </div>
          <div className="mt-5 flex items-center gap-3 border-t border-white/70 pt-5">
            <div className="grid size-10 place-items-center rounded-full bg-slate-800 text-xs font-bold text-white">PR</div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">Workspace owner</p><p className="text-xs text-slate-400">Owner account</p></div>
            <Ellipsis size={18} className="text-slate-400" />
          </div>
        </aside>

        {menuOpen && <button className="fixed inset-0 z-30 bg-slate-900/20 backdrop-blur-sm lg:hidden" aria-label="Close navigation overlay" onClick={() => setMenuOpen(false)} />}

        <section className="min-w-0 flex-1">
          <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Button size="icon" variant="secondary" className="lg:hidden" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={18} /></Button>
              <div><div className="mb-1 flex items-center gap-2 text-xs text-slate-400"><span>Workspace</span><ChevronRight size={12} /><span className="text-slate-600">{active}</span></div><h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{active === "Overview" ? "Good morning, PR 👋" : active}</h1><p className="mt-1 text-sm text-slate-500">Here’s what’s happening with your business today.</p></div>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative hidden w-52 md:block"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search transactions..." className="pl-9" aria-label="Search transactions" /></div>
              <div className="relative">
                <Button size="icon" variant="secondary" aria-label="Notifications" onClick={() => setNotificationsOpen((value) => !value)}><Bell size={17} /></Button>
                <span className="absolute right-2 top-2 size-1.5 rounded-full bg-rose-400 ring-2 ring-white" />
                {notificationsOpen && <div className="absolute right-0 z-20 mt-2 w-64 rounded-2xl border border-white bg-white/95 p-4 shadow-xl backdrop-blur-xl"><p className="text-sm font-semibold">You’re all caught up</p><p className="mt-1 text-xs leading-5 text-slate-500">No new alerts. We’ll let you know when something needs attention.</p></div>}
              </div>
              <Button className="hidden sm:inline-flex" onClick={() => setActive("Invoices")}><Plus size={16} />New invoice</Button>
            </div>
          </header>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-sm font-semibold text-slate-700">Financial overview</h2><p className="mt-0.5 text-xs text-slate-400">A snapshot of your business performance</p></div>
            <div className="flex items-center gap-2"><Button variant="secondary" size="sm"><CalendarDays size={14} />This year <ChevronDown size={13} /></Button><Button variant="secondary" size="sm"><Download size={14} />Export</Button></div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard title="Total balance" amount="₹24,86,500" change="+12.8%" note="vs. last month" icon={Wallet} tint="bg-violet-100 text-violet-700" />
            <MetricCard title="Total income" amount="₹8,42,000" change="+8.2%" note="vs. last month" icon={ArrowDownLeft} tint="bg-emerald-100 text-emerald-700" />
            <MetricCard title="Total expenses" amount="₹3,18,450" change="+4.6%" note="vs. last month" icon={CreditCard} tint="bg-rose-100 text-rose-700" />
            <MetricCard title="Net profit" amount="₹5,23,550" change="+16.4%" note="vs. last month" icon={TrendingUp} tint="bg-sky-100 text-sky-700" />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,.85fr)]">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="font-semibold text-slate-800">Cash flow</h3><p className="mt-1 text-xs text-slate-400">Income vs expenses over time</p></div>
                <div className="flex rounded-xl bg-slate-100/70 p-1">{["30 days", "6 months", "12 months"].map((item) => <button key={item} onClick={() => setPeriod(item)} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${period === item ? "bg-white text-violet-700 shadow-sm" : "text-slate-400 hover:text-slate-700"}`}>{item}</button>)}</div>
              </div>
              <div className="mt-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs text-slate-400">Net cash flow</p><p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">₹5,23,550 <span className="align-middle text-xs font-semibold text-emerald-600">↗ 16.4%</span></p></div><div className="flex gap-4 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-violet-500" />Income</span><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-rose-300" />Expenses</span></div></div>
              <div className="mt-3 h-[245px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={period === "30 days" ? trend.slice(-2) : period === "6 months" ? trend.slice(-6) : trend} margin={{ top: 12, right: 5, left: -20, bottom: 0 }}>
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
              <div className="flex items-center justify-between"><div><h3 className="font-semibold text-slate-800">Expense breakdown</h3><p className="mt-1 text-xs text-slate-400">Where your money goes</p></div><Button size="icon" variant="ghost" aria-label="Expense options"><Ellipsis size={18} /></Button></div>
              <div className="relative mx-auto mt-3 h-[190px] max-w-[240px]">
                <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={spend} dataKey="value" nameKey="name" innerRadius={62} outerRadius={86} paddingAngle={4} stroke="none">{spend.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip formatter={(value) => [`${Number(value)}%`, "Share"]} contentStyle={{ border: "1px solid #eeeaf5", borderRadius: 12, fontSize: 12 }} /></PieChart></ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[11px] text-slate-400">Total spent</span><strong className="mt-1 text-xl text-slate-800">₹3.18L</strong></div>
              </div>
              <div className="mt-2 space-y-3">{spend.map((item) => <div key={item.name} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2 text-slate-500"><i className="size-2.5 rounded-full" style={{ background: item.color }} />{item.name}</span><span className="font-semibold text-slate-700">{item.value}%</span></div>)}</div>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,.85fr)]">
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6"><div><h3 className="font-semibold text-slate-800">Recent transactions</h3><p className="mt-1 text-xs text-slate-400">Your latest business activity</p></div><div className="flex gap-2"><Button variant="secondary" size="sm"><Filter size={13} />Filter</Button><Button variant="ghost" size="sm" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show less" : "View all"}<ArrowUpRight size={13} /></Button></div></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left"><thead><tr className="border-y border-white/80 bg-white/25 text-[10px] font-bold uppercase tracking-[.12em] text-slate-400"><th className="px-6 py-3">Name</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th></tr></thead><tbody>{(showAll ? visibleTransactions : visibleTransactions.slice(0, 4)).map((item) => <tr key={item.name} className="border-b border-white/65 last:border-0"><td className="px-6 py-3.5"><div className="flex items-center gap-3"><span className={`grid size-9 shrink-0 place-items-center rounded-xl text-[10px] font-bold ${item.color}`}>{item.initials}</span><div><p className="text-xs font-semibold text-slate-700">{item.name}</p><p className="mt-0.5 text-[10px] text-slate-400">{item.type}</p></div></div></td><td className="px-4 py-3.5 text-xs text-slate-400">{item.date}</td><td className={`px-4 py-3.5 text-xs font-semibold ${item.amount.startsWith("−") ? "text-slate-700" : "text-emerald-700"}`}>{item.amount}</td><td className="px-4 py-3.5"><Badge tone={item.status === "Completed" ? "green" : "purple"}>{item.status}</Badge></td></tr>)}</tbody></table>{visibleTransactions.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No matching transactions found.</p>}</div>
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between"><div><h3 className="font-semibold text-slate-800">Quick actions</h3><p className="mt-1 text-xs text-slate-400">Common tasks, one tap away</p></div><Badge tone="purple">4 tools</Badge></div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {[
                  { label: "Add income", icon: ArrowDownLeft, color: "bg-emerald-100 text-emerald-700", action: "Transactions" },
                  { label: "Add expense", icon: ArrowDownRight, color: "bg-rose-100 text-rose-700", action: "Transactions" },
                  { label: "Create invoice", icon: FileText, color: "bg-violet-100 text-violet-700", action: "Invoices" },
                  { label: "View reports", icon: Gauge, color: "bg-sky-100 text-sky-700", action: "Analytics" },
                ].map(({ label, icon: Icon, color, action }) => <button key={label} onClick={() => setActive(action)} className="group rounded-2xl border border-white/90 bg-white/45 p-4 text-left transition hover:-translate-y-0.5 hover:bg-white/85 hover:shadow-lg hover:shadow-violet-900/5"><span className={`mb-3 grid size-9 place-items-center rounded-xl ${color}`}><Icon size={17} /></span><span className="block text-xs font-semibold text-slate-700">{label}</span><span className="mt-1 block text-[10px] text-slate-400">Open workspace <ArrowUpRight size={11} className="ml-1 inline" /></span></button>)}
              </div>
              <div className="mt-4 rounded-2xl border border-violet-100/80 bg-gradient-to-r from-violet-50/90 to-rose-50/80 p-4"><div className="flex items-center gap-2 text-violet-700"><Sparkles size={15} /><span className="text-xs font-semibold">Business insight</span></div><p className="mt-2 text-xs leading-5 text-slate-600">Your net profit is trending upward. Keep an eye on operating costs to maintain momentum.</p></div>
            </Card>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pb-3 pt-6 text-[10px] text-slate-400"><span>© 2026 Easy Life Business Suite · Demo dashboard</span><span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-emerald-500" />All systems operational</span></footer>
        </section>
      </div>
    </main>
  );
}

export default App;
