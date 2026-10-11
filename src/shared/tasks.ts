// Where a project's tasks come from: Tatr files in tasks/, or GitHub issues.
export type TaskSourceId = "tatr" | "github";

// One task or issue, the same shape for every source.
export type Task = {
  source: TaskSourceId;
  id: string; // the Tatr folder name, or the issue number
  title: string;
  open: boolean;
  priority?: number; // Tatr only; higher comes first
  tags: string[]; // Tatr tags or GitHub labels
  body: string; // Markdown
  url?: string; // GitHub only: the issue page
};

// What one source found in a project. A source that fails keeps its error,
// so the UI can say why its tasks are missing instead of showing nothing.
export type TaskSourceResult = {
  source: TaskSourceId;
  name: string; // for the UI, like "GitHub issues"
  tasks: Task[];
  partial?: boolean; // there are more open tasks than Hive loaded
  error?: string;
};
