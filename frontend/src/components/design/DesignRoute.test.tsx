import { describe, it, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";
import { AuthProvider } from "../../contexts/AuthContext";
import App from "../../App";

describe("/design route", () => {
  it("is public: it renders without logging in", async () => {
    server.use(http.get("/api/v1/auth/me", () => new HttpResponse(null, { status: 401 })));
    window.history.pushState({}, "", "/design");
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "A quiet evening at camp." })).toBeInTheDocument();
  });
});
