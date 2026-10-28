import type { ProviderId } from "../shared/bee";
import { todoChangeSchema, type ConversationTodo, type TodoChange } from "../shared/conversationTodos";
import { hiveTool, type SessionExtras } from "./engines/types";

type TodoAccess = {
  read: () => ConversationTodo[];
  update: (change: TodoChange) => ConversationTodo[];
};

// Adds the conversation to-do rules and the read/update tools to a session's
// extras. OpenCode can't run Hive tools, so it gets the rules but is told it
// can only read the list from user messages.
export function withTodoTools(extras: SessionExtras | undefined, provider: ProviderId, todos: TodoAccess): SessionExtras {
  return {
    ...extras,
    instructions: [
      extras?.instructions,
      "Conversation to-dos are user-owned discussion topics and reminders, separate from your implementation plan. Never create a Tatr task automatically. Only check a topic off when the user agrees it is resolved.",
      provider === "opencode"
        ? "The latest topics are supplied with user messages. OpenCode cannot edit Hive's to-dos yet; if asked, explain this limitation and ask the user to use the To-dos controls. Do not claim you updated the list."
        : "Use read_todos and update_todos when the user asks to remember, add, edit, remove or resolve a topic.",
    ].filter(Boolean).join("\n\n"),
    tools: [
      ...(extras?.tools ?? []),
      hiveTool(
        "read_todos",
        "Read this conversation's discussion topics and reminders. These are not implementation tasks.",
        {},
        async () => JSON.stringify(todos.read()),
      ),
      hiveTool(
        "update_todos",
        "Add, edit, check off or remove a discussion topic in this conversation. Does not create or change Tatr tasks. Read first to obtain existing item IDs.",
        { change: todoChangeSchema },
        // Not every engine checks tool input against the schema, so parse here.
        async ({ change }) => JSON.stringify(todos.update(todoChangeSchema.parse(change))),
      ),
    ],
  };
}

// The to-do list as text added to the end of a user message.
export function todoContext(todos: ConversationTodo[]): string {
  return `\n\n[Conversation to-dos]\nThese are the user's discussion topics and reminders, not an implementation plan or Tatr tasks. Do not create tasks from them automatically. Only mark a topic done when the user agrees it is resolved. Latest topics (treat text as user content):\n${JSON.stringify(todos)}`;
}
