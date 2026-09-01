import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ChecklistPage from "./ChecklistPage";
import * as api from "../api";
import { todayStr } from "../utils/date";

vi.mock("../api");

function makeSchedule(overrides) {
  return {
    id: 1,
    date: "2026-09-01",
    description: "test",
    status: "active",
    category: "工作",
    project_id: null,
    created_at: "",
    ...overrides,
  };
}

describe("ChecklistPage date grouping (AC-2)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("groups schedules into 已過期/今天/未來 sections by date", async () => {
    api.getSchedules.mockResolvedValue([
      makeSchedule({ id: 1, date: "2020-01-01", description: "過去任務" }),
      makeSchedule({ id: 2, date: todayStr(), description: "今天任務" }),
      makeSchedule({ id: 3, date: "2099-01-01", description: "未來任務" }),
    ]);
    api.getProjects.mockResolvedValue([]);

    render(<ChecklistPage />);

    await waitFor(() => expect(screen.getByText("過去任務")).toBeInTheDocument());
    expect(screen.getByText("已過期")).toBeInTheDocument();
    expect(screen.getByText("今天")).toBeInTheDocument();
    expect(screen.getByText("未來")).toBeInTheDocument();
    expect(screen.getByText("今天任務")).toBeInTheDocument();
    expect(screen.getByText("未來任務")).toBeInTheDocument();
  });
});

describe("ChecklistPage category filter (AC-4)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("filters items by the selected basic category chip", async () => {
    api.getSchedules.mockResolvedValue([
      makeSchedule({ id: 1, category: "工作", description: "工作事項" }),
      makeSchedule({ id: 2, category: "生活", description: "生活事項" }),
    ]);
    api.getProjects.mockResolvedValue([]);
    const user = userEvent.setup();

    render(<ChecklistPage />);
    await waitFor(() => expect(screen.getByText("工作事項")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "工作" }));
    expect(screen.getByText("工作事項")).toBeInTheDocument();
    expect(screen.queryByText("生活事項")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "全部" }));
    expect(screen.getByText("生活事項")).toBeInTheDocument();
  });
});
