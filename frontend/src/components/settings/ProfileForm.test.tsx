import { describe, it, expect } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";
import { ProfileForm } from "./ProfileForm";

const PROFILE = { id: 1, email: "a@b.c", telegram_chat_id: null, recreationgov_email: null, scan_limit: 5 };

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("ProfileForm", () => {
  it("shows 'Save failed' and does not throw when PATCH returns 500", async () => {
    server.use(http.get("/api/v1/users/me", () => HttpResponse.json(PROFILE)));
    server.use(http.patch("/api/v1/users/me", () => HttpResponse.json({ detail: "error" }, { status: 500 })));
    wrap(<ProfileForm />);
    const telegram = await screen.findByLabelText(/telegram chat id/i);
    await userEvent.type(telegram, "999");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText(/save failed/i)).toBeInTheDocument();
  });

  it("hydrates from GET /users/me, submits only changed fields, shows Saved", async () => {
    server.use(http.get("/api/v1/users/me", () => HttpResponse.json(PROFILE)));
    let body: any = null;
    server.use(http.patch("/api/v1/users/me", async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ ...PROFILE, telegram_chat_id: body.telegram_chat_id ?? null });
    }));
    wrap(<ProfileForm />);
    const telegram = await screen.findByLabelText(/telegram chat id/i); // waits for hydration
    await userEvent.type(telegram, "123456");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(body).toEqual({ telegram_chat_id: "123456" }));
    expect(await screen.findByText(/saved/i)).toBeInTheDocument();
  });

  it("says how to find the Telegram chat ID", async () => {
    server.use(http.get("/api/v1/users/me", () => HttpResponse.json(PROFILE)));
    wrap(<ProfileForm />);
    expect(await screen.findByLabelText(/telegram chat id/i)).toHaveAccessibleDescription(
      "Message @userinfobot on Telegram and paste the number it sends you.",
    );
  });

  it("has one orange button, Save", async () => {
    server.use(http.get("/api/v1/users/me", () => HttpResponse.json(PROFILE)));
    const { container } = wrap(<ProfileForm isAdmin />);
    await screen.findByLabelText(/telegram chat id/i);
    const orange = container.querySelectorAll(".bg-accent");
    expect(orange).toHaveLength(1);
    expect(orange[0]).toHaveTextContent("Save");
  });

  it("shows the content between the panels even while the profile loads", async () => {
    server.use(http.get("/api/v1/users/me", async () => {
      await delay("infinite");
      return HttpResponse.json(PROFILE);
    }));
    wrap(<ProfileForm between={<p>look-panel</p>} />);
    expect(screen.getByText("look-panel")).toBeInTheDocument();
    expect(screen.queryByLabelText(/telegram chat id/i)).not.toBeInTheDocument();
  });
});

describe("ProfileForm, Recreation.gov login", () => {
  it("explains it's for admins, without the fields, to everyone else", async () => {
    server.use(http.get("/api/v1/users/me", () => HttpResponse.json(PROFILE)));
    wrap(<ProfileForm />);
    expect(await screen.findByRole("heading", { name: "Recreation.gov login" })).toBeInTheDocument();
    expect(screen.getByText("Admins only")).toBeInTheDocument();
    expect(screen.getByText(/You don't need it to get alerts/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/recreation\.gov password/i)).not.toBeInTheDocument();
  });

  it("lets an admin save a new Recreation.gov password", async () => {
    server.use(http.get("/api/v1/users/me", () => HttpResponse.json(PROFILE)));
    let body: any = null;
    server.use(http.patch("/api/v1/users/me", async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(PROFILE);
    }));
    wrap(<ProfileForm isAdmin />);
    await userEvent.type(await screen.findByLabelText(/recreation\.gov password/i), "hunter22");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(body).toEqual({ recreationgov_password: "hunter22" }));
  });

  it("asks for the current password only when the email changes, and sends it", async () => {
    server.use(http.get("/api/v1/users/me", () => HttpResponse.json(PROFILE)));
    let body: any = null;
    server.use(http.patch("/api/v1/users/me", async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ ...PROFILE, email: body.email });
    }));
    wrap(<ProfileForm />);
    const email = await screen.findByLabelText(/^email$/i);
    expect(screen.queryByLabelText(/current password/i)).toBeNull();
    await userEvent.clear(email);
    await userEvent.type(email, "new@b.c");
    const current = screen.getByLabelText(/current password/i);
    expect(current).toHaveAccessibleDescription("Needed to change the email you sign in with.");
    await userEvent.type(current, "secret123");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(body).toEqual({ email: "new@b.c", current_password: "secret123" }));
  });

  it("shows the server's reason when a save is refused", async () => {
    server.use(http.get("/api/v1/users/me", () => HttpResponse.json(PROFILE)));
    server.use(http.patch("/api/v1/users/me", () =>
      HttpResponse.json({ detail: "Enter your current password to change your email." }, { status: 403 })));
    wrap(<ProfileForm />);
    const email = await screen.findByLabelText(/^email$/i);
    await userEvent.clear(email);
    await userEvent.type(email, "new@b.c");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText("Enter your current password to change your email.")).toBeInTheDocument();
  });
});
