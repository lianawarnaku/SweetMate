export interface CompletionTask { id: string; completed: boolean }
/** Only a completion transition on the same nonempty task set earns a celebration. */
export function finishedTaskSet(previous: readonly CompletionTask[], next: readonly CompletionTask[]): boolean {
  if (!previous.length || previous.length !== next.length || !next.every(task => task.completed)) return false;
  const ids = new Set(next.map(task => task.id));
  return previous.some(task => !task.completed) && previous.every(task => ids.has(task.id));
}
