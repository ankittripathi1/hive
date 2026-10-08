import { basename } from "node:path";
import type { Project } from "../shared/bee";
import { canMakeWorktree } from "./git";
import { saveConfig, type Config } from "./home";

// The projects the user added to the sidebar. The list lives in config.json.
export function projectList(config: Config): Project[] {
  return config.projects.map((path) => ({ name: basename(path), path, git: canMakeWorktree(path) }));
}

// Adds a folder to the sidebar and saves the settings. Adding twice does nothing.
export async function addProject(config: Config, path: string): Promise<Project[]> {
  const clean = path.replace(/\/+$/, "");
  if (!config.projects.includes(clean)) {
    config.projects.push(clean);
    await saveConfig(config);
  }
  return projectList(config);
}

// Removes a folder from the sidebar. The folder itself is not touched.
export async function removeProject(config: Config, path: string): Promise<Project[]> {
  config.projects = config.projects.filter((p) => p !== path);
  await saveConfig(config);
  return projectList(config);
}
