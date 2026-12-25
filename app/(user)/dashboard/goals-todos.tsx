"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/app/components/ui/Button";
import { useAuth } from "@/app/context/AuthContext";
import {
  dateLabel, errorMessage, goalUpdateOf, todoUpdateOf, useCreateGoal, useCreateTodo, useDeleteGoal, useDeleteTodo,
  useGoalOptions, useGoals, useTodos, useUpdateGoal, useUpdateTodo,
  type Goal, type GoalFilters, type GoalStatus, type Todo, type TodoFilters,
} from "./goals-api";

const field = "mt-1 w-full rounded-lg border border-borderPrimary bg-background px-3 py-2 text-textPrimary disabled:opacity-60";
const small = "rounded-lg border border-borderPrimary px-2 py-1 text-sm text-textPrimary disabled:opacity-50 cursor-pointer";
const STATUS: Record<GoalStatus, string> = { ACTIVE: "Active", COMPLETED: "Completed", ARCHIVED: "Archived" };

const optionalDate = z.string().refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a valid date");
const goalSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(200),
  description: z.string().max(2000),
  targetDate: optionalDate,
  progress: z.string().regex(/^(100|[1-9]?\d)$/, "Progress must be a whole number from 0 to 100"),
});
type GoalValues = z.infer<typeof goalSchema>;
const todoSchema = z.object({
  title: z.string().trim().min(1, "Enter a todo").max(200),
  dueDate: optionalDate,
  goalId: z.string(),
});
type TodoValues = z.infer<typeof todoSchema>;

function Problem({ error }: { error: unknown }) {
  return error ? <p role="alert" className="text-sm text-red-600">{errorMessage(error)}</p> : null;
}

export default function GoalsAndTodos() {
  const { user } = useAuth();
  // Keyed by user so nothing of one account's view state survives a switch of account.
  return user ? <div key={user.id} className="grid gap-5 xl:grid-cols-2"><GoalsPanel /><TodosPanel /></div> : null;
}

/* ---------------------------------- goals ---------------------------------- */

function GoalForm({ goal, done }: { goal?: Goal; done: () => void }) {
  const create = useCreateGoal();
  const update = useUpdateGoal();
  const form = useForm<GoalValues>({
    resolver: zodResolver(goalSchema),
    defaultValues: {
      title: goal?.title ?? "", description: goal?.description ?? "",
      targetDate: goal?.targetDate ?? "", progress: String(goal?.progress ?? 0),
    },
  });
  const pending = create.isPending || update.isPending;
  const submit = form.handleSubmit(async (v) => {
    const input = { title: v.title.trim(), description: v.description, targetDate: v.targetDate || null, progress: Number(v.progress) };
    try {
      if (goal) await update.mutateAsync({ goal, input: { ...goalUpdateOf(goal), ...input } });
      else await create.mutateAsync(input);
      form.reset();
      done();
    } catch { /* shown below / by toast */ }
  });
  const error = (name: keyof GoalValues) => {
    const message = form.formState.errors[name]?.message;
    return message ? <span role="alert" className="block text-sm text-red-600">{message}</span> : null;
  };
  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-borderPrimary p-3" aria-label={goal ? "Edit goal" : "New goal"}>
      <label className="block text-sm">Title<input className={field} maxLength={200} disabled={pending} {...form.register("title")} />{error("title")}</label>
      <label className="block text-sm">Description<textarea className={field} rows={2} maxLength={2000} disabled={pending} {...form.register("description")} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm">Target date<input className={field} type="date" disabled={pending} {...form.register("targetDate")} />{error("targetDate")}</label>
        <label className="block text-sm">Progress %<input className={field} inputMode="numeric" disabled={pending} {...form.register("progress")} />{error("progress")}</label>
      </div>
      <Problem error={create.error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : goal ? "Save goal" : "Add goal"}</Button>
        <button type="button" className={small} onClick={done} disabled={pending}>Cancel</button>
      </div>
    </form>
  );
}

function ProgressControl({ goal, disabled }: { goal: Goal; disabled: boolean }) {
  const update = useUpdateGoal();
  // A local draft only while the slider is held; saved once on release, never per step.
  const [draft, setDraft] = useState<number | null>(null);
  const value = draft ?? goal.progress;
  const commit = () => {
    if (draft !== null && draft !== goal.progress) update.mutate({ goal, input: { ...goalUpdateOf(goal), progress: draft } });
    setDraft(null);
  };
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only">Progress for {goal.title}</span>
      <input type="range" min={0} max={100} step={5} value={value} disabled={disabled || update.isPending || goal.status !== "ACTIVE"}
        onChange={(e) => setDraft(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} className="flex-1" />
      <span className="w-10 text-right tabular-nums">{value}%</span>
    </label>
  );
}

function GoalRow({ goal }: { goal: Goal }) {
  const update = useUpdateGoal();
  const remove = useDeleteGoal();
  const [editing, setEditing] = useState(false);
  const busy = update.isPending || remove.isPending;
  const setStatus = (status: GoalStatus) => update.mutate({ goal, input: { ...goalUpdateOf(goal), status } });
  if (editing) return <li><GoalForm goal={goal} done={() => setEditing(false)} /></li>;
  const target = dateLabel(goal.targetDate);
  return (
    <li className="space-y-2 rounded-lg border border-borderPrimary p-3" aria-busy={busy}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{goal.title}</p>
          {goal.description && <p className="text-sm opacity-80 whitespace-pre-line">{goal.description}</p>}
          <p className="text-xs opacity-70">
            {STATUS[goal.status]}{target && ` · Target ${target}`}{goal.overdue && " · Overdue"} · {goal.openTodos} open / {goal.doneTodos} done todos
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {goal.status === "ACTIVE" && <button className={small} disabled={busy} onClick={() => setStatus("COMPLETED")}>Complete</button>}
          {goal.status !== "ACTIVE" && <button className={small} disabled={busy} onClick={() => setStatus("ACTIVE")}>Reopen</button>}
          {goal.status !== "ARCHIVED" && <button className={small} disabled={busy} onClick={() => setStatus("ARCHIVED")}>Archive</button>}
          <button className={small} disabled={busy} onClick={() => setEditing(true)}>Edit</button>
          <button className={small} disabled={busy}
            onClick={() => { if (window.confirm(`Delete “${goal.title}”? Its todos are kept without a goal.`)) remove.mutate(goal); }}>Delete</button>
        </div>
      </div>
      <ProgressControl goal={goal} disabled={busy} />
      {busy && <p role="status" className="text-xs opacity-70">Saving…</p>}
    </li>
  );
}

function GoalsPanel() {
  const [filters, setFilters] = useState<GoalFilters>({ view: "current", page: 0 });
  const [adding, setAdding] = useState(false);
  const goals = useGoals(filters);
  const items = goals.data?.items ?? [];
  return (
    <section className="space-y-3 rounded-xl border border-borderPrimary p-5 text-textPrimary" aria-labelledby="goals-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="goals-heading" className="text-xl font-semibold">My goals</h2>
        <div className="flex gap-2">
          <select aria-label="Goal view" className={small} value={filters.view}
            onChange={(e) => setFilters({ view: e.target.value as GoalFilters["view"], page: 0 })}>
            <option value="current">Active and completed</option>
            <option value="archived">Archived</option>
          </select>
          {!adding && <Button onClick={() => setAdding(true)}>New goal</Button>}
        </div>
      </div>
      <p className="text-sm opacity-70">Only you can see your goals and todos.</p>
      {adding && <GoalForm done={() => setAdding(false)} />}
      {goals.isPending && <p role="status">Loading goals…</p>}
      <Problem error={goals.error} />
      {goals.isError && <button className={small} onClick={() => goals.refetch()}>Try again</button>}
      {goals.isSuccess && items.length === 0 && (
        <p className="text-sm opacity-80">{filters.view === "archived" ? "No archived goals." : filters.page > 0 ? "No more goals." : "No goals yet. Add one to start tracking progress."}</p>
      )}
      <ul className="space-y-2" aria-label="Goals">{items.map((goal) => <GoalRow key={goal.id} goal={goal} />)}</ul>
      {(goals.data?.hasPrevious || goals.data?.hasNext) && (
        <div className="flex gap-2">
          <button className={small} disabled={!goals.data?.hasPrevious} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</button>
          <button className={small} disabled={!goals.data?.hasNext} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</button>
        </div>
      )}
    </section>
  );
}

/* ---------------------------------- todos ---------------------------------- */

function TodoForm({ goals }: { goals: Goal[] }) {
  const create = useCreateTodo();
  const form = useForm<TodoValues>({ resolver: zodResolver(todoSchema), defaultValues: { title: "", dueDate: "", goalId: "" } });
  const submit = form.handleSubmit(async (v) => {
    try {
      await create.mutateAsync({ title: v.title.trim(), dueDate: v.dueDate || null, goalId: v.goalId || null });
      form.reset({ title: "", dueDate: v.dueDate, goalId: v.goalId });
    } catch { /* shown below */ }
  });
  const titleError = form.formState.errors.title?.message ?? form.formState.errors.dueDate?.message;
  return (
    <form onSubmit={submit} className="space-y-2" aria-label="New todo">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-48 flex-1 text-sm">Todo<input className={field} maxLength={200} disabled={create.isPending} {...form.register("title")} /></label>
        <label className="text-sm">Due<input className={field} type="date" disabled={create.isPending} {...form.register("dueDate")} /></label>
        <label className="text-sm">Goal
          <select className={field} disabled={create.isPending} {...form.register("goalId")}>
            <option value="">No goal</option>
            {goals.filter((g) => g.status === "ACTIVE").map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={create.isPending}>{create.isPending ? "Adding…" : "Add"}</Button>
      </div>
      {titleError && <p role="alert" className="text-sm text-red-600">{titleError}</p>}
      <Problem error={create.error} />
    </form>
  );
}

function TodoRow({ todo, goals }: { todo: Todo; goals: Goal[] }) {
  const update = useUpdateTodo();
  const remove = useDeleteTodo();
  const busy = update.isPending || remove.isPending;
  const due = dateLabel(todo.dueDate);
  const change = (input: Partial<ReturnType<typeof todoUpdateOf>>) => update.mutate({ todo, input: { ...todoUpdateOf(todo), ...input } });
  const linkable = goals.filter((g) => g.status === "ACTIVE" || g.id === todo.goalId);
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg border border-borderPrimary px-3 py-2" aria-busy={busy}>
      <input type="checkbox" checked={todo.completed} disabled={busy} aria-label={`Done: ${todo.title}`}
        onChange={(e) => change({ completed: e.target.checked })} />
      <div className="min-w-40 flex-1">
        <p className={todo.completed ? "line-through opacity-60" : ""}>{todo.title}</p>
        <p className="text-xs opacity-70">
          {due ? `Due ${due}` : "No due date"}{todo.overdue && " · Overdue"}{todo.goalTitle && ` · ${todo.goalTitle}`}
        </p>
      </div>
      <select aria-label={`Goal for ${todo.title}`} className={small} disabled={busy} value={todo.goalId ?? ""}
        onChange={(e) => change({ goalId: e.target.value || null })}>
        <option value="">No goal</option>
        {linkable.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        {todo.goalId && !linkable.some((g) => g.id === todo.goalId) && <option value={todo.goalId}>{todo.goalTitle ?? "Current goal"}</option>}
      </select>
      <button className={small} disabled={busy} onClick={() => { if (window.confirm(`Delete “${todo.title}”?`)) remove.mutate(todo); }}>Delete</button>
      {busy && <span role="status" className="text-xs opacity-70">Saving…</span>}
    </li>
  );
}

function TodosPanel() {
  const [filters, setFilters] = useState<TodoFilters>({ filter: "OPEN", page: 0 });
  const todos = useTodos(filters);
  const options = useGoalOptions();
  const goals = options.data ?? [];
  const items = todos.data?.items ?? [];
  const empty =
    filters.page > 0 ? "No more todos."
    : filters.goalId ? "No todos for this goal in this view."
    : filters.filter === "DONE" ? "Nothing completed yet."
    : filters.filter === "OPEN" ? "All caught up. Add a todo above."
    : "No todos yet. Add one above.";
  return (
    <section className="space-y-3 rounded-xl border border-borderPrimary p-5 text-textPrimary" aria-labelledby="todos-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="todos-heading" className="text-xl font-semibold">My todos</h2>
        <div className="flex gap-2">
          <select aria-label="Todo filter" className={small} value={filters.filter}
            onChange={(e) => setFilters({ ...filters, filter: e.target.value as TodoFilters["filter"], page: 0 })}>
            <option value="OPEN">Open</option><option value="DONE">Done</option><option value="ALL">All</option>
          </select>
          <select aria-label="Filter by goal" className={small} value={filters.goalId ?? ""}
            onChange={(e) => setFilters({ ...filters, goalId: e.target.value || undefined, page: 0 })}>
            <option value="">Any goal</option>
            {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </div>
      </div>
      <TodoForm goals={goals} />
      {todos.isPending && <p role="status">Loading todos…</p>}
      <Problem error={todos.error} />
      {todos.isError && <button className={small} onClick={() => todos.refetch()}>Try again</button>}
      {todos.isSuccess && items.length === 0 && <p className="text-sm opacity-80">{empty}</p>}
      <ul className="space-y-2" aria-label="Todos">{items.map((todo) => <TodoRow key={todo.id} todo={todo} goals={goals} />)}</ul>
      {(todos.data?.hasPrevious || todos.data?.hasNext) && (
        <div className="flex gap-2">
          <button className={small} disabled={!todos.data?.hasPrevious} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</button>
          <button className={small} disabled={!todos.data?.hasNext} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</button>
        </div>
      )}
    </section>
  );
}
