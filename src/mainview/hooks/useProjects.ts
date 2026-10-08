import { useEffect, useState } from "react";
import type { Project } from "../../shared/bee";
import { rpc } from "../rpc";

// The projects added to the sidebar, plus actions to add and remove them.
// Bun saves the list in ~/.hive/config.json and sends back the new list.
export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    rpc.request.listProjects({}).then(setProjects);
  }, []);

  return {
    projects,
    add: () => rpc.request.addProject({}).then(setProjects),
    remove: (path: string) => rpc.request.removeProject({ path }).then(setProjects),
  };
}
