import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App";

describe("App toolbar", () => {
  it("renders 匯報、清單、排程 in this order, with 清單 in the middle", () => {
    render(<App />);
    const buttons = screen.getAllByRole("button").map((b) => b.textContent);
    const reportIdx = buttons.indexOf("匯報");
    const checklistIdx = buttons.indexOf("清單");
    const scheduleIdx = buttons.indexOf("排程");

    expect(reportIdx).toBeGreaterThanOrEqual(0);
    expect(checklistIdx).toBeGreaterThan(reportIdx);
    expect(scheduleIdx).toBeGreaterThan(checklistIdx);
  });
});
