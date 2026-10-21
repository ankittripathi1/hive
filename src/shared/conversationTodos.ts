import { z } from "zod";

export type ConversationTodo = { id: string; text: string; done: boolean };

const text = z.string().trim().min(1).max(2000);
export const conversationTodosSchema = z.array(z.object({ id: z.string(), text, done: z.boolean() })).max(200);
export const todoChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), text }).strict(),
  z.object({ action: z.literal("edit"), id: z.string(), text }).strict(),
  z.object({ action: z.literal("check"), id: z.string(), done: z.boolean() }).strict(),
  z.object({ action: z.literal("remove"), id: z.string() }).strict(),
]);
export type TodoChange = z.infer<typeof todoChangeSchema>;

// Apply one item change to the latest list, so concurrent additions never replace it.
export function changeTodos(items: ConversationTodo[], input: TodoChange): ConversationTodo[] {
  const change = todoChangeSchema.parse(input);
  if (change.action === "add") {
    if (items.length >= 200) throw new Error("This conversation already has 200 topics. Remove one before adding another.");
    return [...items, { id: crypto.randomUUID(), text: change.text, done: false }];
  }
  if (!items.some((item) => item.id === change.id)) throw new Error("This topic was removed. Reopen the list to see the latest topics.");
  if (change.action === "remove") return items.filter((item) => item.id !== change.id);
  return items.map((item) => item.id !== change.id ? item : change.action === "edit" ? { ...item, text: change.text } : { ...item, done: change.done });
}
