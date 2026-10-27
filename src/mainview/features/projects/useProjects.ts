import { useEffect, useState } from "react";
import type { Project } from "@shared/bee";
import { onProjectsUpdated, rpc } from "@/rpc";

// The last project action that failed. `retry` runs the same action again.
export type ProjectError = { message: string; retry: () => void };

// The projects added to the sidebar, plus actions to add and remove them.
// Bun saves the list in ~/.hive/config.json and sends back the new list.
// It also pushes the list when the Queen adds a project.
// `loading` is true until the first list arrives, so an empty list is not
// mistaken for "no projects". A failed load, add or remove sets `error`.
export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ProjectError | null>(null);

  // Runs one project request. Success replaces the list and clears the error.
  async function run(what: string, request: () => Promise<Project[]>) {
    try {
      setProjects(await request());
      setError(null);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      setError({ message: `Could not ${what}: ${reason}`, retry: () => run(what, request) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    run("load projects", () => rpc.request.listProjects({}));
    return onProjectsUpdated((list) => {
      setProjects(list);
      setLoading(false);
    });
  }, []);

  return {
    projects,
    loading,
    error,
    dismissError: () => setError(null),
    add: () => run("add the project", () => rpc.request.addProject({})),
    remove: (path: string) => {
      const name = projects.find((p) => p.path === path)?.name ?? path;
      return run(`remove ${name}`, () => rpc.request.removeProject({ path }));
    },
  };
}
