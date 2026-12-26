import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import api, { type ApiError } from "@/app/lib/axios";
import { useAuth } from "@/app/context/AuthContext";
import type { components } from "@/app/types/contracts/engagement";

type S = components["schemas"];
export type Goal = S["Goal"];
export type GoalPage = S["GoalPage"];
export type GoalInput = S["GoalInput"];
export type GoalUpdate = S["GoalUpdate"];
export type GoalStatus = S["GoalStatus"];
export type Todo = S["Todo"];
export type TodoPage = S["TodoPage"];
export type TodoInput = S["TodoInput"];
export type TodoUpdate = S["TodoUpdate"];
export type TodoFilter = S["TodoFilter"];

export interface GoalFilters { view: "current" | "archived"; page: number }
export interface TodoFilters { filter: TodoFilter; goalId?: string; page: number }

/** Records live only on the server; the owner is taken from the session by the service. */
export const goalsApi = {
  goals: async (f: GoalFilters) =>
    (await api.get<GoalPage>("/engagement/goals", {
      params: { page: f.page, limit: 20, status: f.view === "archived" ? "ARCHIVED" : undefined },
    })).data,
  createGoal: async (input: GoalInput) => (await api.post<Goal>("/engagement/goals", input)).data,
  updateGoal: async (id: string, input: GoalUpdate) => (await api.put<Goal>(`/engagement/goals/${id}`, input)).data,
  deleteGoal: async (id: string, version: number) => { await api.delete(`/engagement/goals/${id}`, { params: { version } }); },
  todos: async (f: TodoFilters) =>
    (await api.get<TodoPage>("/engagement/todos", {
      params: { page: f.page, limit: 50, filter: f.filter, goalId: f.goalId || undefined },
    })).data,
  createTodo: async (input: TodoInput) => (await api.post<Todo>("/engagement/todos", input)).data,
  updateTodo: async (id: string, input: TodoUpdate) => (await api.put<Todo>(`/engagement/todos/${id}`, input)).data,
  deleteTodo: async (id: string, version: number) => { await api.delete(`/engagement/todos/${id}`, { params: { version } }); },
};

export const errorMessage = (error: unknown) =>
  (error as ApiError)?.status === 409
    ? "This was changed in another tab or browser. The latest version has been loaded."
    : (error as ApiError)?.message || "The request failed. Please try again.";

const root = (user?: string) => ["engagement", user, "personal"] as const;

export function useGoals(filters: GoalFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "goals", filters],
    queryFn: () => goalsApi.goals(filters),
    enabled: !!user,
    placeholderData: (previous) => previous,
  });
}

/** Active goals for the todo goal picker (archived goals cannot take new todos). */
export function useGoalOptions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "goals", "options"],
    queryFn: async () => (await goalsApi.goals({ view: "current", page: 0 })).items,
    enabled: !!user,
  });
}

export function useTodos(filters: TodoFilters) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "todos", filters],
    queryFn: () => goalsApi.todos(filters),
    enabled: !!user,
    placeholderData: (previous) => previous,
  });
}

type Page<T> = { items: T[]; hasNext: boolean; hasPrevious: boolean };
type Snapshot = [QueryKey, unknown][];

/**
 * Optimistic edit of one record across every cached page that holds it. On failure the
 * snapshot is restored and the server state re-read; on success the server's copy (with its
 * new version) replaces the guess. Both lists are refetched afterwards because a change to one
 * affects the other (goal titles on todos, todo counts on goals).
 */
function useOptimistic<T extends { id: string }, V>(
  kind: "goals" | "todos",
  request: (vars: V) => Promise<T | void>,
  apply: (item: T, vars: V) => T | null,
  idOf: (vars: V) => string,
  success?: string,
) {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = [...root(user?.id), kind];
  const pages = () => client.getQueriesData<Page<T>>({ queryKey: key })
    .filter(([, data]) => data && Array.isArray((data as Page<T>).items));
  return useMutation<T | void, ApiError, V, { snapshot: Snapshot }>({
    mutationFn: request,
    onMutate: async (vars) => {
      await client.cancelQueries({ queryKey: key });
      const snapshot: Snapshot = pages();
      for (const [queryKey, data] of snapshot) {
        const page = data as Page<T>;
        client.setQueryData<Page<T>>(queryKey, {
          ...page,
          items: page.items.flatMap((item) => {
            if (item.id !== idOf(vars)) return [item];
            const next = apply(item, vars);
            return next ? [next] : [];
          }),
        });
      }
      return { snapshot };
    },
    onError: (error, _vars, context) => {
      context?.snapshot.forEach(([queryKey, data]) => client.setQueryData(queryKey, data));
      toast.error(errorMessage(error));
    },
    onSuccess: (saved) => {
      if (saved) {
        for (const [queryKey, data] of pages()) {
          const page = data as Page<T>;
          client.setQueryData<Page<T>>(queryKey, {
            ...page, items: page.items.map((item) => (item.id === saved.id ? saved : item)),
          });
        }
      }
      if (success) toast.success(success);
    },
    onSettled: () => client.invalidateQueries({ queryKey: root(user?.id) }),
  });
}

export function useCreateGoal() {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation<Goal, ApiError, GoalInput>({
    mutationFn: goalsApi.createGoal,
    onSuccess: () => { toast.success("Goal added"); return client.invalidateQueries({ queryKey: root(user?.id) }); },
  });
}

export function useCreateTodo() {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation<Todo, ApiError, TodoInput>({
    mutationFn: goalsApi.createTodo,
    onSuccess: () => client.invalidateQueries({ queryKey: root(user?.id) }),
  });
}

export type GoalChange = { goal: Goal; input: Omit<GoalUpdate, "version"> };
export const useUpdateGoal = () =>
  useOptimistic<Goal, GoalChange>(
    "goals",
    ({ goal, input }) => goalsApi.updateGoal(goal.id, { ...input, version: goal.version }),
    (goal, { input }) => ({
      ...goal, ...input,
      description: input.description ?? "",
      targetDate: input.targetDate ?? null,
      progress: input.status === "COMPLETED" ? 100 : input.progress,
    }),
    ({ goal }) => goal.id,
  );

export const useDeleteGoal = () =>
  useOptimistic<Goal, Goal>("goals", (goal) => goalsApi.deleteGoal(goal.id, goal.version), () => null, (g) => g.id, "Goal deleted");

export type TodoChange = { todo: Todo; input: Omit<TodoUpdate, "version"> };
export const useUpdateTodo = () =>
  useOptimistic<Todo, TodoChange>(
    "todos",
    ({ todo, input }) => goalsApi.updateTodo(todo.id, { ...input, version: todo.version }),
    (todo, { input }) => ({ ...todo, ...input, dueDate: input.dueDate ?? null, goalId: input.goalId ?? null }),
    ({ todo }) => todo.id,
  );

export const useDeleteTodo = () =>
  useOptimistic<Todo, Todo>("todos", (todo) => goalsApi.deleteTodo(todo.id, todo.version), () => null, (t) => t.id);

export const goalUpdateOf = (goal: Goal): Omit<GoalUpdate, "version"> => ({
  title: goal.title, description: goal.description, targetDate: goal.targetDate,
  progress: goal.progress, status: goal.status,
});
export const todoUpdateOf = (todo: Todo): Omit<TodoUpdate, "version"> => ({
  title: todo.title, dueDate: todo.dueDate, completed: todo.completed, goalId: todo.goalId,
});

/** Calendar dates are shown from their parts, so no time-zone shift can move them a day. */
export function dateLabel(date?: string | null) {
  if (!date) return null;
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { dateStyle: "medium" });
}
