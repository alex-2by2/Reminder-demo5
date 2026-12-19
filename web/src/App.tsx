import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import * as Dialog from "@radix-ui/react-dialog";
import * as Accordion from "@radix-ui/react-accordion";
import * as RadioGroup from "@radix-ui/react-radio-group";
import {
  Activity, ArrowRight, Bell, BookOpen, CalendarDays, Check,
  CheckCircle2, ChevronDown, ChevronRight, Circle, Clock3, Cloud, Dumbbell,
  Heart, Home, ListChecks, Moon, MoreHorizontal, Plus, Search, Settings,
  ShieldCheck, Sparkles, Sun, Target, Trash2, Wallet, X,
} from "lucide-react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Button, Card, FieldLabel, Input } from "./components/ui";
import { createReminder, formatDueDate, getHabits, getReminders, localDateTimeValue, saveHabits, saveReminders, subscribeToDataChanges, todayKey, type Habit, type Priority, type Reminder } from "./lib/data";
import { useTheme } from "./theme";

const pageMotion = {
  initial: { opacity: 0, y: 9 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -5 },
};
const easeOut: [number, number, number, number] = [0.22, 1, 0.36, 1];
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.055 } } };
const reveal = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.24, ease: easeOut } } };

function useAppData() {
  const [reminders, setReminders] = useState<Reminder[]>(getReminders);
  const [habits, setHabits] = useState<Habit[]>(getHabits);
  useEffect(() => subscribeToDataChanges(() => {
    setReminders(getReminders());
    setHabits(getHabits());
  }), []);
  return { reminders, habits, refresh: () => { setReminders(getReminders()); setHabits(getHabits()); } };
}

function useInstallPrompt() {
  const [prompt, setPrompt] = useState<Event & { prompt?: () => Promise<void>; userChoice?: Promise<{ outcome: string }> } | null>(null);
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as Event & { prompt?: () => Promise<void>; userChoice?: Promise<{ outcome: string }> });
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  return prompt;
}

function App() {
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const [installDismissed, setInstallDismissed] = useState(() => localStorage.getItem("installBannerDismissed") === "true");
  const [installHelp, setInstallHelp] = useState(false);
  const installPrompt = useInstallPrompt();
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 0.23;

  async function installApp() {
    if (installPrompt?.prompt) {
      await installPrompt.prompt();
      setInstallDismissed(true);
      localStorage.setItem("installBannerDismissed", "true");
    } else {
      setInstallHelp(true);
    }
  }

  return (
    <div className="app-frame">
      <header className="flex items-center justify-between gap-3 py-5">
        <Link to="/home" className="flex min-w-0 items-center gap-3 no-underline">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-500/20"><Sparkles size={21} /></span>
          <span className="min-w-0"><span className="block truncate text-sm font-extrabold tracking-tight">EASY LIFE TOOLS</span><span className="block text-[10px] font-semibold uppercase tracking-[.16em] muted">Make every day lighter</span></span>
        </Link>
        <Button variant="glass" size="icon" aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={toggleTheme}>
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </Button>
      </header>

      <main className="min-h-[58dvh]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname} initial={pageMotion.initial} animate={pageMotion.animate} exit={pageMotion.exit} transition={{ duration, ease: easeOut }}>
            <Routes location={location}>
              <Route path="/home" element={<HomeScreen />} />
              <Route path="/add" element={<AddScreen />} />
              <Route path="/more" element={<MoreScreen />} />
              <Route path="/settings" element={<SettingsScreen theme={theme} onToggleTheme={toggleTheme} />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      <div className="bottom-chrome">
        <div className="bottom-chrome-inner space-y-2.5">
          {!installDismissed && (
            <div className="install-banner flex items-center gap-3 px-4 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-[var(--accent)]"><Cloud size={18} /></span>
              <div className="min-w-0 flex-1"><p className="text-xs font-bold">Install App</p><p className="text-[10px] muted">Add Easy Life Tools to your home screen</p></div>
              <Button size="sm" onClick={installApp}>Install</Button>
              <button className="grid size-8 shrink-0 place-items-center rounded-full muted" aria-label="Dismiss install banner" onClick={() => { setInstallDismissed(true); localStorage.setItem("installBannerDismissed", "true"); }}><X size={15} /></button>
            </div>
          )}
          <nav className="nav-glass flex items-center gap-1 p-1.5" aria-label="Main navigation">
            {[
              { to: "/home", label: "Home", icon: Home },
              { to: "/add", label: "Add", icon: Plus },
              { to: "/more", label: "More", icon: MoreHorizontal },
              { to: "/settings", label: "Settings", icon: Settings },
            ].map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className="nav-link no-underline" aria-label={label}>
                {({ isActive }) => <>
                  {isActive && <motion.span layoutId="active-nav-pill" className="absolute inset-0 rounded-[19px] bg-violet-500/10 shadow-[inset_0_0_0_1px_rgba(139,111,218,.13)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <Icon className="relative z-10" size={19} strokeWidth={isActive ? 2.4 : 1.8} />
                  <span className="relative z-10">{label}</span>
                </>}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>

      <Dialog.Root open={installHelp} onOpenChange={setInstallHelp}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content className="modal-sheet fixed left-1/2 top-1/2 z-[70] -translate-x-1/2 -translate-y-1/2">
            <div className="flex items-center justify-between"><Dialog.Title className="text-lg font-extrabold">Install Easy Life Tools</Dialog.Title><Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close"><X size={18} /></Button></Dialog.Close></div>
            <Dialog.Description className="mt-2 text-sm muted">Open your browser menu and choose <strong>Add to Home screen</strong> or <strong>Install app</strong>. The exact wording depends on your browser.</Dialog.Description>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function HomeScreen() {
  const { reminders, habits, refresh } = useAppData();
  const navigate = useNavigate();
  const pending = reminders.filter((item) => item.status !== "completed").sort((a,b) => new Date(a.time).getTime() - new Date(b.time).getTime());
  const completed = reminders.filter((item) => item.status === "completed").length;
  const today = reminders.filter((item) => item.time?.slice(0,10) === todayKey());
  const todayDone = today.filter((item) => item.status === "completed").length;
  const progress = today.length ? Math.round(todayDone / today.length * 100) : 0;

  function completeTask(task: Reminder) {
    const legacy = window as Window & { toggleStatus?: (id: number | string) => void };
    if (legacy.toggleStatus) legacy.toggleStatus(task.id);
    else saveReminders(reminders.map((item) => item.id === task.id ? { ...item, status: item.status === "completed" ? "pending" : "completed", completedAt: item.status === "completed" ? undefined : new Date().toISOString() } : item));
    refresh();
  }
  function removeTask(task: Reminder) {
    const legacy = window as Window & { deleteReminder?: (id: number | string) => void };
    if (legacy.deleteReminder) legacy.deleteReminder(task.id);
    else saveReminders(reminders.filter((item) => item.id !== task.id));
    refresh();
  }
  function checkIn(habit: Habit) {
    const legacy = window as Window & { checkInHabit?: (id: number | string) => void };
    if (legacy.checkInHabit) legacy.checkInHabit(habit.id);
    else {
      const key = todayKey();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayDateKey = todayKey(yesterday);
      saveHabits(habits.map((item) => item.id === habit.id ? { ...item, streak: item.lastCheckIn === key ? item.streak : (item.lastCheckIn === yesterdayDateKey ? (item.streak || 0)+1 : 1), lastCheckIn: key, history: [...new Set([...(item.history || []), key])] } : item));
    }
    refresh();
  }

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-5">
      <motion.div variants={reveal} className="pt-2">
        <p className="mb-2 text-xs font-bold uppercase tracking-[.18em] muted">{new Intl.DateTimeFormat(undefined,{weekday:"long",month:"long",day:"numeric"}).format(new Date())}</p>
        <h1 className="page-heading">A little more calm.<br /><span className="text-[var(--accent)]">A lot more done.</span></h1>
        <p className="mt-2 text-sm muted">Your day, organized around what matters.</p>
      </motion.div>

      <motion.div variants={reveal} className="grid grid-cols-2 gap-3">
        <Card className="p-4"><div className="flex items-center justify-between"><span className="text-xs font-semibold muted">Today's progress</span><Target size={17} className="text-[var(--accent)]" /></div><p className="mt-3 text-3xl font-extrabold tracking-tight">{progress}%</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-violet-500/10"><motion.div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500" initial={{width:0}} animate={{width:progress+"%"}} transition={{duration:.7,ease:easeOut}} /></div><p className="mt-2 text-[10px] muted">{todayDone} of {today.length} tasks complete</p></Card>
        <Card className="p-4"><div className="flex items-center justify-between"><span className="text-xs font-semibold muted">Open tasks</span><ListChecks size={17} className="text-[var(--accent)]" /></div><p className="mt-3 text-3xl font-extrabold tracking-tight">{pending.length}</p><p className="mt-2 text-[10px] muted">{completed} completed overall</p><button onClick={()=>navigate("/add")} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)]">Add a task <ArrowRight size={13}/></button></Card>
      </motion.div>

      <motion.section variants={reveal} className="space-y-3">
        <div className="flex items-center justify-between"><div><h2 className="text-base font-extrabold">Upcoming tasks</h2><p className="text-xs muted">One step at a time</p></div><Button size="sm" variant="glass" onClick={()=>navigate("/add")}><Plus size={14}/> Add</Button></div>
        {pending.length === 0 ? <Card className="px-5 py-8 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-violet-500/10 text-[var(--accent)]"><CheckCircle2 size={23}/></span><p className="mt-3 font-bold">You're all caught up</p><p className="mt-1 text-xs muted">Add a task whenever something comes to mind.</p></Card> : pending.slice(0,6).map((task) => <div key={task.id} className="task-row flex items-center gap-3 p-3">
          <button onClick={()=>completeTask(task)} aria-label={`Complete ${task.task}`} className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-[var(--accent)]"><Circle size={19}/></button>
          <div className="min-w-0 flex-1"><p className="break-words text-sm font-bold">{task.task}</p><p className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] muted"><Clock3 size={11}/>{formatDueDate(task.time)}<span className={`priority-dot priority-${task.priority || "medium"}`}/>{task.priority || "medium"}</p></div>
          <button onClick={()=>removeTask(task)} className="grid size-8 shrink-0 place-items-center rounded-xl muted hover:text-rose-500" aria-label={`Delete ${task.task}`}><Trash2 size={15}/></button>
        </div>)}
      </motion.section>

      <motion.section variants={reveal} className="space-y-3">
        <div className="flex items-center justify-between"><div><h2 className="text-base font-extrabold">Daily habits</h2><p className="text-xs muted">Small actions, lasting change</p></div><span className="text-xs font-semibold muted">{habits.length} habits</span></div>
        {habits.length === 0 ? <Card className="p-5"><p className="text-sm font-bold">Build a rhythm that sticks</p><p className="mt-1 text-xs muted">Your habits from the existing app will appear here.</p></Card> : habits.slice(0,5).map((habit) => {
          const checked = habit.lastCheckIn === todayKey();
          return <div key={habit.id} className="task-row flex items-center gap-3 p-3"><span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-rose-500/10 text-rose-500"><Heart size={18}/></span><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold">{habit.name}</p><p className="text-[10px] muted">{habit.streak || 0} day streak</p></div><Button size="sm" variant={checked ? "glass" : "success"} disabled={checked} onClick={()=>checkIn(habit)}>{checked ? <><Check size={14}/> Done</> : "Check in"}</Button></div>;
        })}
      </motion.section>
    </motion.div>
  );
}

const templates = [
  { group: "Events", items: ["Meeting", "Birthday", "Appointment", "Travel", "Payment due"] },
  { group: "Personal", items: ["Workout", "Study session", "Shopping", "Call someone"] },
];

function AddScreen() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [time, setTime] = useState(localDateTimeValue);
  const [priority, setPriority] = useState<Priority>("medium");
  const [repeat, setRepeat] = useState("none");
  const [tags, setTags] = useState("");
  const [assignee, setAssignee] = useState("");
  const [project, setProject] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [template, setTemplate] = useState("");
  const [saving, setSaving] = useState(false);

  function applyTemplate(value: string) {
    setTemplate(value);
    if (!title.trim()) setTitle(value);
    setTemplateOpen(false);
  }
  function suggestTime() {
    const next = new Date();
    next.setHours(next.getHours()+1,0,0,0);
    setTime(localDateTimeValue(next));
  }
  function suggestPriority() {
    const text = title.toLowerCase();
    setPriority(/urgent|asap|deadline|important|emergency/.test(text) ? "high" : /sometime|optional|when free|later/.test(text) ? "low" : "medium");
  }
  function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !time) return;
    setSaving(true);
    const reminder = createReminder({ task:title.trim(), notes:notes.trim(), time, priority, repeat, tags:tags.trim(), assignee:assignee.trim(), project:project.trim() });
    saveReminders([...getReminders(), reminder]);
    setSaving(false);
    navigate("/home");
  }

  return <div className="space-y-5 pt-2">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] muted">Plan it, then let it go</p><h1 className="page-heading mt-2">Add a task</h1><p className="mt-2 text-sm muted">Capture the details. We'll help you keep track.</p></div>
    <form onSubmit={saveTask} className="space-y-4">
      <Card className="space-y-4 p-4 sm:p-5">
        <div><FieldLabel htmlFor="task-title">Task title *</FieldLabel><Input id="task-title" value={title} onChange={e=>setTitle(e.target.value)} placeholder="What needs to get done?" maxLength={200} required autoFocus /></div>
        <div className="grid grid-cols-1 gap-3">
          <div><FieldLabel>DATE &amp; TIME *</FieldLabel><div className="flex min-w-0 gap-2"><button type="button" onClick={()=>setDateOpen(true)} className="glass-input flex min-w-0 flex-1 items-center gap-2 text-left text-sm"><CalendarDays size={17} className="shrink-0 text-[var(--accent)]"/><span className="min-w-0 flex-1 truncate">{time ? formatDueDate(time) : "Choose date and time"}</span><ChevronDown size={15} className="shrink-0 muted"/></button><Button type="button" size="icon" variant="glass" aria-label="Suggest date and time" onClick={suggestTime}><Sparkles size={17}/></Button></div></div>
          <div><FieldLabel>PRIORITY</FieldLabel><div className="flex min-w-0 gap-2"><div className="glass-input flex min-w-0 flex-1 items-center gap-3"><span className={`priority-dot priority-${priority} shrink-0`}/><select value={priority} onChange={e=>setPriority(e.target.value as Priority)} className="min-w-0 flex-1 appearance-none bg-transparent text-sm font-semibold capitalize text-[var(--text-primary)] outline-none"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select><ChevronDown size={15} className="shrink-0 muted"/></div><Button type="button" size="icon" variant="glass" aria-label="Suggest priority" onClick={suggestPriority}><Sparkles size={17}/></Button></div></div>
        </div>
        <div><FieldLabel htmlFor="repeat">Repeat</FieldLabel><select id="repeat" value={repeat} onChange={e=>setRepeat(e.target.value)} className="glass-input"><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="yearly">Every year</option></select></div>
        <Button type="button" variant="glass" className="w-full justify-between" onClick={()=>setTemplateOpen(true)}><span className="flex items-center gap-2"><BookOpen size={16}/> Select a template {template && <span className="text-[var(--accent)]">· {template}</span>}</span><ChevronRight size={16}/></Button>
      </Card>

      <Accordion.Root type="single" collapsible value={advancedOpen ? "advanced" : ""} onValueChange={value=>setAdvancedOpen(value==="advanced")} className="glass-card overflow-hidden">
        <Accordion.Item value="advanced">
          <Accordion.Header><Accordion.Trigger className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold"><span className="flex items-center gap-2"><Sparkles size={16} className="text-[var(--accent)]"/> Advanced Options</span><motion.span animate={{rotate:advancedOpen?180:0}}><ChevronDown size={17}/></motion.span></Accordion.Trigger></Accordion.Header>
          <Accordion.Content className="overflow-hidden px-5 pb-5 data-[state=open]:animate-[accordion-down_.22s_ease-out] data-[state=closed]:animate-[accordion-up_.18s_ease-in]">
            <div className="space-y-3 border-t border-[var(--surface-border)] pt-4">
              <div><FieldLabel htmlFor="task-notes">Notes</FieldLabel><textarea id="task-notes" value={notes} onChange={e=>setNotes(e.target.value)} className="glass-input min-h-24 resize-y" placeholder="Add helpful details..." maxLength={3000}/></div>
              <div><FieldLabel htmlFor="task-tags">Tags</FieldLabel><Input id="task-tags" value={tags} onChange={e=>setTags(e.target.value)} placeholder="work, personal, urgent"/></div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div><FieldLabel htmlFor="task-assignee">Assignee</FieldLabel><Input id="task-assignee" value={assignee} onChange={e=>setAssignee(e.target.value)} placeholder="Optional"/></div><div><FieldLabel htmlFor="task-project">Project</FieldLabel><Input id="task-project" value={project} onChange={e=>setProject(e.target.value)} placeholder="Optional"/></div></div>
            </div>
          </Accordion.Content>
        </Accordion.Item>
      </Accordion.Root>

      <div className="grid grid-cols-2 gap-3 pb-2"><Button type="submit" variant="success" className="w-full" disabled={saving || !title.trim() || !time}>{saving ? "Saving…" : <><Check size={17}/> Save Task</>}</Button><Button type="button" variant="primary" className="w-full bg-gradient-to-r from-violet-500 to-indigo-600" onClick={()=>navigate("/home")}>Cancel</Button></div>
    </form>

    <Dialog.Root open={dateOpen} onOpenChange={setDateOpen}>
      <Dialog.Portal><Dialog.Overlay className="modal-overlay"/><Dialog.Content className="modal-sheet fixed left-1/2 top-1/2 z-[70] -translate-x-1/2 -translate-y-1/2">
        <div className="flex items-center justify-between"><Dialog.Title className="text-lg font-extrabold">Set Date and Time</Dialog.Title><Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close date picker"><X size={18}/></Button></Dialog.Close></div>
        <Dialog.Description className="mt-1 text-xs muted">Choose when this task should be due.</Dialog.Description>
        <div className="mt-5 space-y-4"><div><FieldLabel htmlFor="due-date-time">DATE &amp; TIME *</FieldLabel><Input id="due-date-time" type="datetime-local" value={time} onChange={e=>setTime(e.target.value)}/></div><div className="flex gap-2"><Button variant="glass" className="flex-1" onClick={()=>setTime(localDateTimeValue())}>Today</Button><Button variant="glass" className="flex-1" onClick={()=>{const d=new Date();d.setDate(d.getDate()+1);d.setHours(9,0,0,0);setTime(localDateTimeValue(d));}}>Tomorrow 9 AM</Button></div><Button className="w-full" onClick={()=>setDateOpen(false)}>Confirm date &amp; time</Button></div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>

    <Dialog.Root open={templateOpen} onOpenChange={setTemplateOpen}>
      <Dialog.Portal><Dialog.Overlay className="modal-overlay"/><Dialog.Content className="modal-sheet fixed left-1/2 top-1/2 z-[70] -translate-x-1/2 -translate-y-1/2">
        <div className="flex items-center justify-between"><Dialog.Title className="text-lg font-extrabold">Select Template</Dialog.Title><Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close templates"><X size={18}/></Button></Dialog.Close></div>
        <RadioGroup.Root value={template} onValueChange={applyTemplate} className="mt-4 space-y-4">
          {templates.map(group=><div key={group.group}><p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.14em] muted">{group.group}</p><div className="space-y-2">{group.items.map(item=><RadioGroup.Item key={item} value={item} className="flex w-full items-center gap-3 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-soft)] px-4 py-3 text-left text-sm font-semibold data-[state=checked]:border-violet-400/60 data-[state=checked]:bg-violet-500/10"><span className="grid size-5 place-items-center rounded-full border border-current"><RadioGroup.Indicator className="size-2.5 rounded-full bg-[var(--accent)]"/></span>{item}</RadioGroup.Item>)}</div></div>)}
        </RadioGroup.Root>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </div>;
}

const toolColors: Record<string, string> = {
  violet: "bg-violet-500/10 text-violet-500",
  rose: "bg-rose-500/10 text-rose-500",
  emerald: "bg-emerald-500/10 text-emerald-600",
  sky: "bg-sky-500/10 text-sky-500",
  amber: "bg-amber-500/10 text-amber-600",
  pink: "bg-pink-500/10 text-pink-500",
  indigo: "bg-indigo-500/10 text-indigo-500",
};
const tools = [
  { title:"Calendar", subtitle:"See your schedule", icon:CalendarDays, page:"calendar", color:"violet" },
  { title:"Pomodoro", subtitle:"Focus in sessions", icon:Clock3, page:"pomodoro", color:"rose" },
  { title:"Finance", subtitle:"Track money", icon:Wallet, page:"finance", color:"emerald" },
  { title:"Student mode", subtitle:"Study and plan", icon:BookOpen, page:"student", color:"sky" },
  { title:"Health & fitness", subtitle:"Care for yourself", icon:Dumbbell, page:"health", color:"amber" },
  { title:"Wellbeing", subtitle:"Mood and sleep", icon:Heart, page:"wellbeing", color:"pink" },
  { title:"Analytics", subtitle:"Review progress", icon:Activity, page:"analytics", color:"indigo" },
  { title:"Notifications", subtitle:"Manage alerts", icon:Bell, page:"notifications", color:"violet" },
];
function MoreScreen() {
  const [query,setQuery] = useState("");
  const filtered = useMemo(()=>tools.filter(item=>(item.title+" "+item.subtitle).toLowerCase().includes(query.toLowerCase())),[query]);
  function openTool(page:string) {
    const legacy = window as Window & { switchPage?: (id:string)=>void };
    if (legacy.switchPage) legacy.switchPage(page);
    else window.location.assign("../index.html");
  }
  return <div className="space-y-5 pt-2">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] muted">Everything in one place</p><h1 className="page-heading mt-2">Explore tools</h1><p className="mt-2 text-sm muted">A little help for every part of your day.</p></div>
    <div className="relative"><Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 muted"/><Input value={query} onChange={e=>setQuery(e.target.value)} className="pl-11" placeholder="Search tools and features…"/></div>
    <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 gap-3">
      {filtered.map(({title,subtitle,icon:Icon,page,color})=><motion.button variants={reveal} key={title} onClick={()=>openTool(page)} className="glass-card min-w-0 p-4 text-left transition-transform active:scale-[.97]"><span className={`grid size-11 place-items-center rounded-2xl ${toolColors[color]}`}><Icon size={20}/></span><span className="mt-4 block break-words text-sm font-extrabold">{title}</span><span className="mt-1 block text-[10px] muted">{subtitle}</span><span className="mt-3 flex items-center justify-end text-[var(--accent)]"><ArrowRight size={15}/></span></motion.button>)}
    </motion.div>
    {filtered.length===0 && <Card className="p-6 text-center text-sm muted">No tools match that search.</Card>}
  </div>;
}

function SettingsScreen({theme,onToggleTheme}:{theme:"light"|"dark";onToggleTheme:()=>void}) {
  const [userName,setUserName] = useState(()=>localStorage.getItem("userName") || "Your account");
  const [saved,setSaved] = useState(false);
  return <div className="space-y-5 pt-2">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] muted">Make it feel like yours</p><h1 className="page-heading mt-2">Settings</h1><p className="mt-2 text-sm muted">Your preferences, your pace.</p></div>
    <Card className="space-y-4 p-5">
      <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-violet-500/10 text-[var(--accent)]"><Settings size={20}/></span><div><p className="font-extrabold">Appearance</p><p className="text-xs muted">One theme across your app</p></div></div>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-soft)] p-3"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-violet-500/10 text-[var(--accent)]">{theme==="dark"?<Moon size={17}/>:<Sun size={17}/>}</span><div><p className="text-sm font-bold">{theme==="dark"?"Dark mode":"Light mode"}</p><p className="text-[10px] muted">Saved on this device</p></div></div><Button variant="glass" size="sm" onClick={onToggleTheme}>Switch theme</Button></div>
    </Card>
    <Card className="space-y-3 p-5"><div className="flex items-center gap-3"><ShieldCheck size={19} className="text-[var(--accent)]"/><div><p className="font-extrabold">Profile</p><p className="text-xs muted">Your personal workspace</p></div></div><div><FieldLabel htmlFor="profile-name">Display name</FieldLabel><Input id="profile-name" value={userName} onChange={e=>{setUserName(e.target.value);setSaved(false);}} maxLength={80}/></div><Button variant="success" className="w-full" onClick={()=>{localStorage.setItem("userName",userName.trim());setSaved(true);}}>{saved?<><Check size={15}/> Saved</>:"Save profile"}</Button></Card>
    <Card className="flex items-center gap-3 p-4"><span className="grid size-10 place-items-center rounded-xl bg-sky-500/10 text-sky-500"><Cloud size={18}/></span><div className="min-w-0 flex-1"><p className="text-sm font-bold">Your data stays yours</p><p className="text-xs muted">This migration keeps the current local data keys and Firebase sync contract.</p></div></Card>
  </div>;
}

export default App;
