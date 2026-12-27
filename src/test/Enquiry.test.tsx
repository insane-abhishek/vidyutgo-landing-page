import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Enquiry } from "@/components/Enquiry";

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(["Charging", "Pricing", "Support"])("shows the webhook's %s result", async category => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ category }) });
  vi.stubGlobal("fetch", fetch);
  render(<Enquiry />);
  const input = screen.getByLabelText("Your enquiry");
  const button = screen.getByRole("button");
  fireEvent.change(input, { target: { value: "  " } });
  expect(button).toBeDisabled();
  fireEvent.change(input, { target: { value: " Dummy message " } });
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(fetch).toHaveBeenCalledWith("/api/enquiry", expect.objectContaining({
    method: "POST", body: JSON.stringify({ message: "Dummy message" }),
  }));
  expect(await screen.findByText(category)).toBeVisible();
  fireEvent.change(input, { target: { value: "Another enquiry" } });
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("keeps the message for a retry if n8n returns an unexpected category", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ category: "Other" }) }));
  render(<Enquiry />);
  const input = screen.getByLabelText("Your enquiry");
  fireEvent.change(input, { target: { value: "Dummy enquiry" } });
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByRole("alert")).toHaveTextContent("try again");
  expect(input).toHaveValue("Dummy enquiry");
  expect(screen.getByRole("button")).toBeEnabled();
});
