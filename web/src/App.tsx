import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import * as Dialog from "@radix-ui/react-dialog";
import * as Accordion from "@radix-ui/react-accordion";
import * as RadioGroup from "@radix-ui/react-radio-group";
import {
  ArrowRight, BookOpen, CalendarDays, Check,
  CheckCircle2, ChevronDown, ChevronRight, Circle, Clock3, Cloud,
  Heart, Home, ListChecks, Moon, MoreHorizontal, Pencil, Plus, Search, Settings,
  ShieldCheck, Sparkles, Sun, Target, Trash2, X,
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

type InstallPromptEvent = Event & {
  prompt?: () => Promise<void>;
  userChoice?: Promise<{ outcome: string }>;
};

function useInstallPrompt() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  return [prompt, setPrompt] as const;
}

function App() {
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const [installDismissed, setInstallDismissed] = useState(() => localStorage.getItem("installBannerDismissed") === "true");
  const [installHelp, setInstallHelp] = useState(false);
  const [installPrompt, setInstallPrompt] = useInstallPrompt();
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : 0.23;

  useEffect(() => {
    const onInstalled = () => {
      setInstallDismissed(true);
      localStorage.setItem("installBannerDismissed", "true");
      setInstallPrompt(null);
    };
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, [setInstallPrompt]);

  async function installApp() {
    const promptEvent = installPrompt;
    if (!promptEvent?.prompt) {
      setInstallHelp(true);
      return;
    }
    setInstallPrompt(null);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === "accepted") {
        setInstallDismissed(true);
        localStorage.setItem("installBannerDismissed", "true");
      }
    } catch {
      setInstallHelp(true);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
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
    </MotionConfig>
  );
}

function invokeLegacyAction(action: string) {
  type LegacyBridge = Window & { switchPage?: (page:string)=>void; openModal?: (id:string)=>void };
  const legacy = window as unknown as LegacyBridge & Record<string, unknown>;
  const page = action.match(/^switchPage\('([^']+)'\)$/);
  if (page && allowedLegacyPages.has(page[1])) { if (legacy.switchPage) legacy.switchPage(page[1]); else window.location.assign('../index.html'); return; }
  const modal = action.match(/^openModal\('([^']+)'\)$/);
  if (modal && allowedLegacyModals.has(modal[1])) { if (legacy.openModal) legacy.openModal(modal[1]); else window.location.assign('../index.html'); return; }
  if (action === "restore") { const fileInput = document.getElementById("restoreFileInput") as HTMLInputElement | null; if (fileInput) fileInput.click(); else window.location.assign("../index.html"); return; }
  const functionName = action.match(/^([A-Za-z_$][\w$]*)\(\)$/)?.[1];
  const candidate = functionName ? legacy[functionName] : undefined;
  if (functionName && allowedLegacyActions.has(functionName) && typeof candidate === 'function') { (candidate as () => void).call(window); return; }
  window.location.assign('../index.html');
}

const allowedLegacyActions = new Set([
  "openMedicineModal","openVehicleModal","openShoppingModal","openTravelModal","openLifeEventsModal",
  "openSubModal","openSecretModal","openBirthdayModal","openHomeManagementModal","openQuickNotesModal",
  "exportAllData","openQRModal","startVoiceCommand","openAICoachModal","openAppStatsModal","openLeaderboard",
  "openHealthDashboard","openRewardsModal","openEmergencyContactsModal","openAutomationModal","openNotifCentreModal",
  "openSavingsGoalModal","openGlobalSearch","openTaskDepsModal","openWeeklyPlanner","openHabitCalendarModal",
  "openFullCalendarModal","openTaskStatsModal","openHealthTipsModal","openFamilyModal","openWarrantyModal",
  "openEMICalcModal","openShiftModal","openFocusModeFromHome","openCycleModal","openFitnessModal",
  "openRecipePlannerModal","openWebhooksModal","openSubscriptionModal",
]);
const allowedLegacyPages = new Set(["finance","student","journal"]);
const allowedLegacyModals = new Set(["smartImportModal","aiRecommendModal","smartReminderModal","widgetPageModal","webPushModal"]);
const homeQuickTools = [
  { label:'Calendar', emoji:'📆', action:'openFullCalendarModal()' },
  { label:'Focus', emoji:'🎯', action:'openFocusModeFromHome()' },
  { label:'Finance', emoji:'💰', action:"switchPage('finance')" },
  { label:'Quick Notes', emoji:'📝', action:'openQuickNotesModal()' },
  { label:'Shopping', emoji:'🛒', action:'openShoppingModal()' },
  { label:'Health', emoji:'❤️', action:'openHealthDashboard()' },
];
function HomeScreen() {
  const reduceMotion = useReducedMotion();
  const { reminders, habits, refresh } = useAppData();
  const navigate = useNavigate();
  const [sortBy,setSortBy] = useState<"due"|"priority"|"newest">("due");
  const [filterBy,setFilterBy] = useState<"all"|"today"|"high"|"overdue"|"completed">("all");
  const [searchQuery,setSearchQuery] = useState("");
  const [editingTask,setEditingTask] = useState<Reminder | null>(null);
  const [actionError,setActionError] = useState("");
  const pending = reminders.filter((item) => item.status !== "completed");
  const visibleTasks = reminders.filter(item => {
    const isCompleted = item.status === "completed";
    if (filterBy === "completed" && !isCompleted) return false;
    if (filterBy !== "completed" && isCompleted) return false;
    const dueTime = new Date(item.time).getTime();
    const matchesFilter = filterBy === "today" ? item.time?.slice(0,10) === todayKey()
      : filterBy === "high" ? item.priority === "high"
      : filterBy === "overdue" ? Number.isFinite(dueTime) && dueTime < Date.now()
      : filterBy === "all" ? Number.isFinite(dueTime) && dueTime >= Date.now()
      : true;
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch = !query || [item.task,item.notes,item.tags,item.project,item.assignee].some(value => String(value || "").toLowerCase().includes(query));
    return matchesFilter && matchesSearch;
  }).sort((a,b) => {
    if (sortBy === "priority") {
      const rank: Record<string,number> = { high:0, medium:1, low:2 };
      return (rank[a.priority || "medium"] ?? 1) - (rank[b.priority || "medium"] ?? 1);
    }
    if (sortBy === "newest") return Number(b.id) - Number(a.id);
    return new Date(a.time).getTime() - new Date(b.time).getTime();
  });
  const completed = reminders.filter((item) => item.status === "completed").length;
  const today = reminders.filter((item) => item.time?.slice(0,10) === todayKey());
  const todayDone = today.filter((item) => item.status === "completed").length;
  const progress = today.length ? Math.round(todayDone / today.length * 100) : 0;

  function completeTask(task: Reminder) {
    setActionError("");
    try {
      const legacy = window as Window & { toggleStatus?: (id: number | string) => void };
      if (legacy.toggleStatus) legacy.toggleStatus(task.id);
      else saveReminders(reminders.map((item) => item.id === task.id ? { ...item, status: item.status === "completed" ? "pending" : "completed", completedAt: item.status === "completed" ? undefined : new Date().toISOString() } : item));
      refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Task could not be updated. Your saved data has been left unchanged.");
    }
  }
  function saveEditedTask() {
    if (!editingTask || !editingTask.task.trim() || !editingTask.time) return;
    setActionError("");
    try {
      saveReminders(getReminders().map(item => item.id === editingTask.id ? { ...item, task: editingTask.task.trim(), time: editingTask.time, priority: editingTask.priority, notes: editingTask.notes?.trim() || "" } : item));
      setEditingTask(null);
      refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Task could not be saved. Your existing task was left unchanged.");
    }
  }
  function removeTask(task: Reminder) {
    setActionError("");
    try {
      const legacy = window as Window & { deleteReminder?: (id: number | string) => void };
      if (legacy.deleteReminder) legacy.deleteReminder(task.id);
      else saveReminders(reminders.filter((item) => item.id !== task.id));
      refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Task could not be deleted. Your saved data has been left unchanged.");
    }
  }
  function checkIn(habit: Habit) {
    setActionError("");
    try {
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
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Habit could not be updated. Your saved data has been left unchanged.");
    }
  }

  return (
    <motion.div variants={reduceMotion ? undefined : stagger} initial={reduceMotion ? false : "hidden"} animate={reduceMotion ? undefined : "show"} className="space-y-5">
      {actionError && <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-600">{actionError}</p>}
      <motion.div variants={reveal} className="pt-2">
        <p className="mb-2 text-xs font-bold uppercase tracking-[.18em] muted">{new Intl.DateTimeFormat(undefined,{weekday:"long",month:"long",day:"numeric"}).format(new Date())}</p>
        <h1 className="page-heading">A little more calm.<br /><span className="text-[var(--accent)]">A lot more done.</span></h1>
        <p className="mt-2 text-sm muted">Your day, organized around what matters.</p>
      </motion.div>

      <motion.div variants={reveal} className="grid grid-cols-2 gap-3">
        <Card className="p-4"><div className="flex items-center justify-between"><span className="text-xs font-semibold muted">Today's progress</span><Target size={17} className="text-[var(--accent)]" /></div><p className="mt-3 text-3xl font-extrabold tracking-tight">{progress}%</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-violet-500/10"><motion.div className="progress-striped h-full rounded-full" initial={reduceMotion ? false : {width:0}} animate={{width:progress+"%"}} transition={reduceMotion ? {duration:0} : {duration:.7,ease:easeOut}} /></div><p className="mt-2 text-[10px] muted">{todayDone} of {today.length} tasks complete</p></Card>
        <Card className="p-4"><div className="flex items-center justify-between"><span className="text-xs font-semibold muted">Open tasks</span><ListChecks size={17} className="text-[var(--accent)]" /></div><p className="mt-3 text-3xl font-extrabold tracking-tight">{pending.length}</p><p className="mt-2 text-[10px] muted">{completed} completed overall</p><button onClick={()=>navigate("/add")} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)]">Add a task <ArrowRight size={13}/></button></Card>
      </motion.div>

      <motion.section variants={reveal} className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="text-sm font-extrabold">Quick tools</h2><button onClick={()=>navigate("/more")} className="text-xs font-bold text-[var(--accent)]">View all</button></div>
        <div className="flex gap-2 overflow-x-auto px-1 pb-2">{homeQuickTools.map(tool=><button key={tool.label} onClick={()=>invokeLegacyAction(tool.action)} className="glass-control flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2.5 text-xs font-bold whitespace-nowrap active:scale-[.97]"><span>{tool.emoji}</span>{tool.label}</button>)}</div>
      </motion.section>

      <motion.section variants={reveal} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-base font-extrabold">Upcoming tasks</h2><p className="text-xs muted">One step at a time</p></div><div className="flex items-center gap-2"><select aria-label="Sort tasks" value={sortBy} onChange={event=>setSortBy(event.target.value as "due"|"priority"|"newest")} className="glass-input min-h-9 w-auto rounded-xl px-3 py-1.5 text-xs font-semibold"><option value="due">Sort: Due date</option><option value="priority">Sort: Priority</option><option value="newest">Sort: Newest</option></select><Button size="sm" variant="glass" onClick={()=>navigate("/add")}><Plus size={14}/> Add</Button></div></div>
        <Input value={searchQuery} onChange={event=>setSearchQuery(event.target.value)} placeholder="Search tasks, notes, tags or projects…" aria-label="Search tasks" />
        <div className="flex flex-wrap gap-2">{([{value:"all",label:"Upcoming"},{value:"today",label:"Today"},{value:"overdue",label:"Overdue"},{value:"high",label:"High priority"},{value:"completed",label:"Completed"}] as const).map(item=><button key={item.value} onClick={()=>setFilterBy(item.value)} aria-pressed={filterBy===item.value} className={filterBy===item.value ? "rounded-full border border-violet-400/40 bg-violet-500/10 px-3 py-2 text-[11px] font-bold text-[var(--accent)]" : "rounded-full border border-[var(--surface-border)] bg-[var(--surface-soft)] px-3 py-2 text-[11px] font-bold muted"}>{item.label}</button>)}</div>
        {visibleTasks.length === 0 ? <Card className="px-5 py-8 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-violet-500/10 text-[var(--accent)]"><CheckCircle2 size={23}/></span><p className="mt-3 font-bold">{filterBy === "completed" ? "No completed tasks yet" : filterBy === "overdue" ? "Nothing overdue" : "You're all caught up"}</p><p className="mt-1 text-xs muted">{filterBy === "completed" ? "Completed tasks will appear here." : "Add a task whenever something comes to mind."}</p></Card> : visibleTasks.slice(0,8).map((task) => <div key={task.id} className="task-row flex items-center gap-3 p-3">
          <button onClick={()=>completeTask(task)} aria-label={`${task.status === "completed" ? "Reopen" : "Complete"} ${task.task}`} className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-[var(--accent)]">{task.status === "completed" ? <CheckCircle2 size={19}/> : <Circle size={19}/>} </button>
          <div className="min-w-0 flex-1"><p className={`break-words text-sm font-bold ${task.status === "completed" ? "line-through opacity-60" : ""}`}>{task.task}</p><p className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] muted"><Clock3 size={11}/>{formatDueDate(task.time)}<span className={`priority-dot priority-${task.priority || "medium"}`}/>{task.priority || "medium"}</p></div>
          <button onClick={()=>setEditingTask({...task})} className="grid size-8 shrink-0 place-items-center rounded-xl muted hover:text-[var(--accent)]" aria-label={`Edit ${task.task}`}><Pencil size={15}/></button>
          <button onClick={()=>removeTask(task)} className="grid size-8 shrink-0 place-items-center rounded-xl muted hover:text-rose-500" aria-label={`Delete ${task.task}`}><Trash2 size={15}/></button>
        </div>)}
      </motion.section>

      <Dialog.Root open={!!editingTask} onOpenChange={open=>{if(!open)setEditingTask(null);}}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-overlay" />
          <Dialog.Content className="modal-sheet fixed left-1/2 top-1/2 z-[70] -translate-x-1/2 -translate-y-1/2">
            <div className="flex items-center justify-between"><Dialog.Title className="text-lg font-extrabold">Edit task</Dialog.Title><Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close editor"><X size={18}/></Button></Dialog.Close></div>
            <Dialog.Description className="mt-1 text-xs muted">Update this task without changing its reminder settings or other saved details.</Dialog.Description>
            {editingTask && <div className="mt-4 space-y-3">
              <div><FieldLabel htmlFor="edit-task-title">Task title *</FieldLabel><Input id="edit-task-title" value={editingTask.task} onChange={event=>setEditingTask({...editingTask,task:event.target.value})} maxLength={200} required /></div>
              <div><FieldLabel htmlFor="edit-task-time">Date &amp; time *</FieldLabel><Input id="edit-task-time" type="datetime-local" value={editingTask.time} onChange={event=>setEditingTask({...editingTask,time:event.target.value})} required /></div>
              <div><FieldLabel htmlFor="edit-task-priority">Priority</FieldLabel><select id="edit-task-priority" value={editingTask.priority || "medium"} onChange={event=>setEditingTask({...editingTask,priority:event.target.value as Priority})} className="glass-input"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
              <div><FieldLabel htmlFor="edit-task-notes">Notes</FieldLabel><textarea id="edit-task-notes" value={editingTask.notes || ""} onChange={event=>setEditingTask({...editingTask,notes:event.target.value})} className="glass-input min-h-24 resize-y" maxLength={3000}/></div>
              <div className="flex gap-2"><Button className="flex-1" disabled={!editingTask.task.trim() || !editingTask.time} onClick={saveEditedTask}>Save changes</Button><Button variant="glass" className="flex-1" onClick={()=>setEditingTask(null)}>Cancel</Button></div>
            </div>}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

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
  const [saveError, setSaveError] = useState("");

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
    setSaveError("");
    try {
      const reminder = createReminder({ task:title.trim(), notes:notes.trim(), time, priority, repeat, tags:tags.trim(), assignee:assignee.trim(), project:project.trim() });
      saveReminders([...getReminders(), reminder]);
      navigate("/home");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Task could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-5 pt-2">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] muted">Plan it, then let it go</p><h1 className="page-heading mt-2">Add a task</h1><p className="mt-2 text-sm muted">Capture the details. We'll help you keep track.</p></div>
    <form onSubmit={saveTask} className="space-y-4">
      {saveError && <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-600">{saveError}</p>}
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
type MoreTool = { id: string; title: string; subtitle: string; emoji: string; action: string; color: string };
type MorePin = { id: string; icon: string; label: string; action: string };

const tools: MoreTool[] = [
  { id:"finance", title:"Finance", subtitle:"Money, budgets and ledger", emoji:"💰", action:"switchPage('finance')", color:"emerald" },
  { id:"student", title:"Student Mode", subtitle:"Study and learning", emoji:"📚", action:"switchPage('student')", color:"sky" },
  { id:"journal", title:"Daily Journal", subtitle:"Capture your thoughts", emoji:"📓", action:"switchPage('journal')", color:"violet" },
  { id:"medicine", title:"Medicine", subtitle:"Medication reminders", emoji:"💊", action:"openMedicineModal()", color:"rose" },
  { id:"vehicle", title:"Vehicle", subtitle:"Car, fuel and service log", emoji:"🚗", action:"openVehicleModal()", color:"sky" },
  { id:"shopping", title:"Shopping", subtitle:"Lists and essentials", emoji:"🛒", action:"openShoppingModal()", color:"emerald" },
  { id:"travel", title:"Travel", subtitle:"Trips and plans", emoji:"✈️", action:"openTravelModal()", color:"sky" },
  { id:"lifeevents", title:"Life Events", subtitle:"Important milestones", emoji:"🌟", action:"openLifeEventsModal()", color:"amber" },
  { id:"subscriptions", title:"Subscriptions", subtitle:"Recurring services", emoji:"🔄", action:"openSubModal()", color:"indigo" },
  { id:"secret", title:"Secret Space", subtitle:"Private notes and items", emoji:"🔐", action:"openSecretModal()", color:"violet" },
  { id:"birthdays", title:"Birthdays", subtitle:"Remember special days", emoji:"🎂", action:"openBirthdayModal()", color:"pink" },
  { id:"home-management", title:"Home Management", subtitle:"Household tasks", emoji:"🏠", action:"openHomeManagementModal()", color:"sky" },
  { id:"quick-notes", title:"Quick Notes", subtitle:"Save a thought fast", emoji:"📝", action:"openQuickNotesModal()", color:"amber" },
  { id:"backup", title:"Backup", subtitle:"Export your app data", emoji:"📦", action:"exportAllData()", color:"indigo" },
  { id:"restore", title:"Restore", subtitle:"Restore a saved backup", emoji:"♻️", action:"restore", color:"emerald" },
  { id:"qr-share", title:"QR Share", subtitle:"Share with a QR code", emoji:"📱", action:"openQRModal()", color:"violet" },
  { id:"voice-add", title:"Voice Add", subtitle:"Capture tasks by voice", emoji:"🎤", action:"startVoiceCommand()", color:"rose" },
  { id:"ai-coach", title:"AI Coach", subtitle:"Guidance and planning", emoji:"🧠", action:"openAICoachModal()", color:"indigo" },
  { id:"app-stats", title:"App Stats", subtitle:"Your usage overview", emoji:"📈", action:"openAppStatsModal()", color:"sky" },
  { id:"achievements", title:"Achievements", subtitle:"Missions and rewards", emoji:"🏆", action:"openLeaderboard()", color:"amber" },
  { id:"health-dashboard", title:"Health Dashboard", subtitle:"Your wellbeing overview", emoji:"❤️", action:"openHealthDashboard()", color:"rose" },
  { id:"rewards", title:"Rewards", subtitle:"Points and rewards", emoji:"🎁", action:"openRewardsModal()", color:"pink" },
  { id:"emergency", title:"Emergency Contacts", subtitle:"Important contacts", emoji:"🚨", action:"openEmergencyContactsModal()", color:"rose" },
  { id:"automation", title:"Automation", subtitle:"Smart rules and actions", emoji:"⚙️", action:"openAutomationModal()", color:"indigo" },
  { id:"notifications", title:"Notifications", subtitle:"Manage your alerts", emoji:"🔔", action:"openNotifCentreModal()", color:"amber" },
  { id:"savings", title:"Savings Goal", subtitle:"Plan future savings", emoji:"🎯", action:"openSavingsGoalModal()", color:"emerald" },
  { id:"global-search", title:"Search All", subtitle:"Find anything quickly", emoji:"🔍", action:"openGlobalSearch()", color:"sky" },
  { id:"task-deps", title:"Task Dependencies", subtitle:"Connect related tasks", emoji:"🔗", action:"openTaskDepsModal()", color:"violet" },
  { id:"import", title:"Smart Import", subtitle:"Turn text into tasks", emoji:"📥", action:"openModal('smartImportModal')", color:"indigo" },
  { id:"weekly", title:"Weekly Plan", subtitle:"Plan your week", emoji:"🗓️", action:"openWeeklyPlanner()", color:"sky" },
  { id:"habitcal", title:"Habit Calendar", subtitle:"Track habit history", emoji:"🔥", action:"openHabitCalendarModal()", color:"rose" },
  { id:"fullcal", title:"Full Calendar", subtitle:"See the whole month", emoji:"📆", action:"openFullCalendarModal()", color:"violet" },
  { id:"taskstats", title:"Task Stats", subtitle:"Productivity reports", emoji:"📊", action:"openTaskStatsModal()", color:"indigo" },
  { id:"ai-ideas", title:"AI Ideas", subtitle:"Get helpful suggestions", emoji:"✨", action:"openModal('aiRecommendModal')", color:"amber" },
  { id:"health", title:"Health Tips", subtitle:"Wellness suggestions", emoji:"💪", action:"openHealthTipsModal()", color:"emerald" },
  { id:"family", title:"Family", subtitle:"Shared family workspace", emoji:"👨‍👩‍👧", action:"openFamilyModal()", color:"pink" },
  { id:"smart", title:"Smart Alerts", subtitle:"Context-aware reminders", emoji:"🧠", action:"openModal('smartReminderModal')", color:"indigo" },
  { id:"warranty", title:"Warranty", subtitle:"Track product coverage", emoji:"🛡️", action:"openWarrantyModal()", color:"sky" },
  { id:"emi", title:"EMI Calculator", subtitle:"Estimate monthly payments", emoji:"🧮", action:"openEMICalcModal()", color:"emerald" },
  { id:"shift", title:"Shifts & Attendance", subtitle:"Work schedules", emoji:"🔄", action:"openShiftModal()", color:"violet" },
  { id:"focus", title:"Focus Mode", subtitle:"Deep work sessions", emoji:"🎯", action:"openFocusModeFromHome()", color:"rose" },
  { id:"cycle", title:"Cycle Tracker", subtitle:"Personal cycle tracking", emoji:"🌸", action:"openCycleModal()", color:"pink" },
  { id:"fitness", title:"Fitness Log", subtitle:"Movement and activity", emoji:"🏃", action:"openFitnessModal()", color:"emerald" },
  { id:"widgets", title:"Widgets", subtitle:"Customize your dashboard", emoji:"🧩", action:"openModal('widgetPageModal')", color:"sky" },
  { id:"meals", title:"Meal Planner", subtitle:"Recipes and meal plans", emoji:"🍲", action:"openRecipePlannerModal()", color:"amber" },
  { id:"webhooks2", title:"Webhooks", subtitle:"Connect other services", emoji:"🔗", action:"openWebhooksModal()", color:"indigo" },
  { id:"myplan", title:"My Plan", subtitle:"Subscription and billing", emoji:"👑", action:"openSubscriptionModal()", color:"amber" },
  { id:"webpush", title:"Push Alerts", subtitle:"Background notifications", emoji:"🔔", action:"openModal('webPushModal')", color:"rose" },
];

function readMorePins(): MorePin[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem("morePinnedFeatures") || "[]");
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    return parsed.filter((value): value is MorePin => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const pin = value as Partial<MorePin>;
      if (
        typeof pin.id !== "string" || !pin.id.trim() || pin.id.length > 64 ||
        typeof pin.icon !== "string" || pin.icon.length > 16 ||
        typeof pin.label !== "string" || !pin.label.trim() || pin.label.length > 64 ||
        typeof pin.action !== "string" || !pin.action.trim() || pin.action.length > 128 ||
        seen.has(pin.id)
      ) return false;
      seen.add(pin.id);
      return true;
    }).slice(0, 6);
  } catch {
    return [];
  }
}

const toolGroups = {
  "Productivity": new Set(["achievements","automation","focus","global-search","habitcal","fullcal","task-deps","taskstats","weekly","smart","notifications","widgets","voice-add","ai-coach","ai-ideas","app-stats","rewards"]),
  "Money & work": new Set(["finance","student","savings","emi","shift","subscriptions"]),
  "Health & lifestyle": new Set(["medicine","vehicle","shopping","travel","health-dashboard","health","cycle","fitness","meals","warranty"]),
  "Family & personal": new Set(["journal","lifeevents","secret","birthdays","home-management","quick-notes","family","emergency"]),
  "Tools & integrations": new Set(["backup","restore","qr-share","webhooks2","myplan","webpush","import"]),
};
const toolGroupNames = ["All tools", ...Object.keys(toolGroups)];
function getToolGroup(id: string) {
  return toolGroupNames.slice(1).find(group => (toolGroups as Record<string, Set<string>>)[group].has(id)) || "Tools & integrations";
}

function MoreScreen() {
  const reduceMotion = useReducedMotion();
  const [query,setQuery] = useState("");
  const [group,setGroup] = useState("All tools");
  const [pins,setPins] = useState<MorePin[]>(readMorePins);
  const filtered = useMemo(()=>tools.filter(item=>(group === "All tools" || getToolGroup(item.id) === group) && (item.title+" "+item.subtitle).toLowerCase().includes(query.toLowerCase())),[query,group]);

  function runLegacyAction(action: string) { invokeLegacyAction(action); }

  function togglePin(tool: MoreTool) {
    const legacy = window as Window & { toggleMorePin?: (id:string,icon:string,label:string,action:string)=>void; syncToCloud?: ()=>void };
    if (legacy.toggleMorePin) {
      legacy.toggleMorePin(tool.id,tool.emoji,tool.title,tool.action);
      setPins(readMorePins());
      return;
    }
    const exists = pins.some(pin=>pin.id===tool.id);
    if (!exists && pins.length >= 6) return;
    const next = exists ? pins.filter(pin=>pin.id!==tool.id) : [...pins,{id:tool.id,icon:tool.emoji,label:tool.title,action:tool.action}];
    localStorage.setItem("morePinnedFeatures",JSON.stringify(next));
    legacy.syncToCloud?.();
    setPins(next);
  }

  return <div className="space-y-5 pt-2">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] muted">Everything in one place</p><h1 className="page-heading mt-2">Explore tools</h1><p className="mt-2 text-sm muted">Your everyday tools, ready when you need them.</p></div>
    <div className="relative"><Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 muted"/><Input value={query} onChange={e=>setQuery(e.target.value)} className="pl-11" placeholder="Search tools and features…" aria-label="Search tools and features"/></div>
    <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter tools by category">{toolGroupNames.map(name=><button key={name} type="button" aria-pressed={group===name} onClick={()=>setGroup(name)} className={group===name ? "shrink-0 rounded-full border border-violet-400/40 bg-violet-500/10 px-3 py-2 text-[11px] font-bold text-[var(--accent)]" : "shrink-0 rounded-full border border-[var(--surface-border)] bg-[var(--surface-soft)] px-3 py-2 text-[11px] font-bold muted"}>{name}</button>)}</div>
    <div className="flex items-center justify-between"><p className="text-[11px] font-semibold muted">{filtered.length} tools</p>{group!=="All tools" && <button type="button" onClick={()=>setGroup("All tools")} className="text-[11px] font-bold text-[var(--accent)]">Clear category</button>}</div>
    {pins.length>0 && <section><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-extrabold">Quick Access</h2><span className="text-[10px] muted">{pins.length}/6 pinned</span></div><div className="flex gap-2 overflow-x-auto pb-2">{pins.map(pin=><button key={pin.id} onClick={()=>runLegacyAction(pin.action)} className="glass-control flex min-w-[104px] shrink-0 flex-col items-center gap-1 rounded-2xl px-3 py-3 text-center"><span className="text-xl">{pin.icon}</span><span className="max-w-[100px] truncate text-[11px] font-bold">{pin.label}</span></button>)}</div></section>}
    <motion.div variants={reduceMotion ? undefined : stagger} initial={reduceMotion ? false : "hidden"} animate={reduceMotion ? undefined : "show"} className="grid grid-cols-2 gap-3">
      {filtered.map(tool=><motion.article variants={reveal} key={tool.id} className="tool-card glass-card relative min-w-0 p-4"><button type="button" onClick={()=>runLegacyAction(tool.action)} className="tool-card-action flex h-full w-full flex-col items-start text-left" aria-label={`Open ${tool.title}. ${tool.subtitle}`}><span className={`grid size-11 place-items-center rounded-2xl ${toolColors[tool.color]}`}><span className="text-xl" aria-hidden="true">{tool.emoji}</span></span><span className="mt-4 block break-words pr-8 text-sm font-extrabold">{tool.title}</span><span className="mt-1 block text-[10px] muted">{tool.subtitle}</span><span className="mt-3 flex w-full items-center justify-end text-[var(--accent)]"><ArrowRight size={15}/></span></button><button type="button" onClick={()=>togglePin(tool)} aria-pressed={pins.some(pin=>pin.id===tool.id)} aria-label={pins.some(pin=>pin.id===tool.id)?"Unpin "+tool.title:"Pin "+tool.title} className="tool-pin absolute right-3 top-3 grid size-8 place-items-center rounded-full text-base muted hover:bg-violet-500/10 hover:text-[var(--accent)]">{pins.some(pin=>pin.id===tool.id)?"★":"☆"}</button></motion.article>)}
    </motion.div>
    {filtered.length===0 && <Card className="p-6 text-center text-sm muted">No tools match that search.</Card>}
  </div>;
}

function SettingsScreen({theme,onToggleTheme}:{theme:"light"|"dark";onToggleTheme:()=>void}) {
  return <div className="space-y-5 pt-2">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] muted">Make it feel like yours</p><h1 className="page-heading mt-2">Settings</h1><p className="mt-2 text-sm muted">Your preferences, your pace.</p></div>
    <Card className="space-y-4 p-5">
      <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-violet-500/10 text-[var(--accent)]"><Settings size={20}/></span><div><p className="font-extrabold">Appearance</p><p className="text-xs muted">One theme across your app</p></div></div>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-soft)] p-3"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-violet-500/10 text-[var(--accent)]">{theme==="dark"?<Moon size={17}/>:<Sun size={17}/>}</span><div><p className="text-sm font-bold">{theme==="dark"?"Dark mode":"Light mode"}</p><p className="text-[10px] muted">Saved on this device</p></div></div><Button variant="glass" size="sm" onClick={onToggleTheme}>Switch theme</Button></div>
    </Card>
    <Card className="space-y-3 p-5"><div className="flex items-center gap-3"><ShieldCheck size={19} className="text-[var(--accent)]"/><div><p className="font-extrabold">Account &amp; data safety</p><p className="text-xs muted">Migration protection</p></div></div><p className="text-sm leading-6 muted">Your existing Firebase account, cloud sync, backups and security settings remain on the current production app until the React migration has passed full compatibility checks. No account or saved data is being moved or reset in this stage.</p></Card>
    <Card className="flex items-center gap-3 p-4"><span className="grid size-10 place-items-center rounded-xl bg-sky-500/10 text-sky-500"><Cloud size={18}/></span><div className="min-w-0 flex-1"><p className="text-sm font-bold">Your data stays yours</p><p className="text-xs muted">This migration keeps the current local data keys and Firebase sync contract.</p></div></Card>
  </div>;
}

export default App;
