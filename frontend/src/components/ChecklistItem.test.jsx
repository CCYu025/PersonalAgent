import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ChecklistItem from "./ChecklistItem";
import * as api from "../api";

vi.mock("../api");

const schedule = {
  id: 1,
  date: "2026-09-01",
  description: "測試任務",
  category: "工作",
  project_id: null,
};

describe("ChecklistItem 打勾完成 + 5 秒撤銷 (AC-3)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    api.completeSchedule.mockResolvedValue({});
    api.undoCompleteSchedule.mockResolvedValue({});
    api.commitCompleteSchedule.mockResolvedValue({});
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a 5s countdown after check, and commits + notifies parent after 5s", async () => {
    const onCompleted = vi.fn();
    render(<ChecklistItem schedule={schedule} onCompleted={onCompleted} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("checkbox"));
      await Promise.resolve();
    });

    expect(api.completeSchedule).toHaveBeenCalledWith(1);
    expect(screen.getByText(/已完成（5s）/)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(api.commitCompleteSchedule).toHaveBeenCalledWith(1);
    expect(onCompleted).toHaveBeenCalledWith(1);
  });

  it("undo cancels the pending completion and restores the checkbox", async () => {
    render(<ChecklistItem schedule={schedule} onCompleted={vi.fn()} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("checkbox"));
      await Promise.resolve();
    });
    expect(screen.getByText(/已完成/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "撤銷" }));
      await Promise.resolve();
    });

    expect(api.undoCompleteSchedule).toHaveBeenCalledWith(1);
    expect(screen.queryByText(/已完成/)).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });
});
