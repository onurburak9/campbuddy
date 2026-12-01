import { useAuth } from "../../contexts/AuthContext";

/** Who is looking at a public page. "unknown" until the session check answers. */
export type Visitor = "signed-in" | "signed-out" | "unknown";

/**
 * Public pages offer "Log in" only to a signed-out visitor and "Dashboard" only
 * to a signed-in one. While the check is out they offer neither, so a signed-in
 * visitor never sees "Log in" flash by.
 */
export function useVisitor(): Visitor {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return "unknown";
  return isAuthenticated ? "signed-in" : "signed-out";
}
