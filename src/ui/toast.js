let stack = null;

function ensureStack() {
  if (stack && document.body.contains(stack)) return stack;
  stack = document.createElement("div");
  stack.className = "toasts";
  stack.setAttribute("role", "status");
  document.body.appendChild(stack);
  return stack;
}

/** type: "info" | "error" */
export function toast(message, type = "info", duration = 3200) {
  const item = document.createElement("div");
  item.className = `toast ${type === "error" ? "error" : ""}`;
  item.textContent = message;
  ensureStack().appendChild(item);
  setTimeout(() => item.remove(), duration);
}
