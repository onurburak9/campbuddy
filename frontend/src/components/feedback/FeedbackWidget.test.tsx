import { describe, it, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { server } from "../../test/server";
import { FeedbackWidget } from "./FeedbackWidget";

function renderWidget(path = "/scans/12") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <FeedbackWidget />
    </MemoryRouter>
  );
}

describe("FeedbackWidget", () => {
  it("warns that feedback is posted publicly without the user's email", async () => {
    renderWidget();
    await userEvent.click(screen.getByRole("button", { name: /send feedback/i }));
    expect(screen.getByText(/public github issue tracker without your email/i)).toBeInTheDocument();
  });

  it("submits the current page path and message, then shows a success state", async () => {
    let body: unknown;
    server.use(
      http.post("/api/v1/feedback", async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 202 });
      })
    );
    renderWidget("/scans/12");
    await userEvent.click(screen.getByRole("button", { name: /send feedback/i }));
    await userEvent.type(screen.getByRole("textbox"), "The button does nothing");
    await userEvent.click(screen.getByRole("button", { name: /^send$/i }));
    await waitFor(() => expect(screen.getByText(/thanks/i)).toBeInTheDocument());
    expect(body).toEqual({ page_path: "/scans/12", message: "The button does nothing" });
  });

  it("shows an inline error and preserves the message when the request fails", async () => {
    server.use(http.post("/api/v1/feedback", () => HttpResponse.json({ detail: "down" }, { status: 502 })));
    renderWidget();
    await userEvent.click(screen.getByRole("button", { name: /send feedback/i }));
    await userEvent.type(screen.getByRole("textbox"), "Still broken");
    await userEvent.click(screen.getByRole("button", { name: /^send$/i }));
    await waitFor(() => expect(screen.getByText(/couldn.t send feedback/i)).toBeInTheDocument());
    expect(screen.getByRole("textbox")).toHaveValue("Still broken");
  });

  it("disables the send button until a message is entered", async () => {
    renderWidget();
    await userEvent.click(screen.getByRole("button", { name: /send feedback/i }));
    expect(screen.getByRole("button", { name: /^send$/i })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox"), "x");
    expect(screen.getByRole("button", { name: /^send$/i })).not.toBeDisabled();
  });

  it("renders the dialog in <body>, outside a transformed sidebar that would trap it", async () => {
    render(
      <MemoryRouter>
        <nav data-testid="rail" style={{ transform: "translateX(0)" }}>
          <FeedbackWidget />
        </nav>
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole("button", { name: /send feedback/i }));
    const dialog = screen.getByRole("dialog", { name: "Send feedback" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByTestId("rail")).not.toContainElement(dialog);
    expect(document.body).toContainElement(dialog);
  });

  it("starts in the message box, and Escape closes it and returns focus to the button", async () => {
    renderWidget();
    const trigger = screen.getByRole("button", { name: /send feedback/i });
    await userEvent.click(trigger);
    expect(screen.getByRole("textbox", { name: "Your feedback" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes when the shaded backdrop is clicked", async () => {
    renderWidget();
    await userEvent.click(screen.getByRole("button", { name: /send feedback/i }));
    await userEvent.click(screen.getByTestId("feedback-backdrop"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

