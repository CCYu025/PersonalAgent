import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AddScheduleForm from "./AddScheduleForm";
import * as api from "../api";

vi.mock("../api");

// Isolate AddScheduleForm's own logic from react-day-picker's calendar internals.
vi.mock("react-day-picker", () => ({
  DayPicker: ({ onSelect }) => (
    <button type="button" onClick={() => onSelect(new Date("2026-09-05T00:00:00"))}>
      pick-date
    </button>
  ),
}));

async function fillDateAndDescription(user) {
  await user.click(screen.getByText("選擇日期"));
  await user.click(screen.getByText("pick-date"));
  await user.type(screen.getByPlaceholderText("工作事項描述"), "買菜");
}

describe("AddScheduleForm 基本類別必填 (AC-5)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks submit and shows a hint when category is not selected", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<AddScheduleForm onAdd={onAdd} onCancel={() => {}} />);

    await fillDateAndDescription(user);
    await user.click(screen.getByText("確認新增"));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByText("請選擇基本類別")).toBeInTheDocument();
  });

  it("category dropdown only offers the 5 fixed categories, not 未分類", () => {
    render(<AddScheduleForm onAdd={() => {}} onCancel={() => {}} />);
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["選擇基本類別", "工作", "生活", "學習", "健康", "其他"]);
  });

  it("submits with the selected category once chosen", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<AddScheduleForm onAdd={onAdd} onCancel={() => {}} />);

    await fillDateAndDescription(user);
    await user.selectOptions(screen.getByRole("combobox"), "工作");
    await user.click(screen.getByText("確認新增"));

    expect(onAdd).toHaveBeenCalledWith("2026-09-05", "買菜", "工作", null);
  });
});

describe("AddScheduleForm 專案類別可選 (AC-6, AC-7)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    api.getProjects.mockResolvedValue([{ id: 1, name: "既有專案" }]);
    api.createProject.mockResolvedValue({ id: 2, name: "新專案" });
  });

  it("defaults to collapsed with project left unset", () => {
    render(<AddScheduleForm onAdd={() => {}} onCancel={() => {}} />);
    expect(screen.getByText("＋ 設定專案類別")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("搜尋或輸入新專案名稱")).not.toBeInTheDocument();
  });

  it("submits with project_id null when the combobox is never opened", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<AddScheduleForm onAdd={onAdd} onCancel={() => {}} />);

    await fillDateAndDescription(user);
    await user.selectOptions(screen.getByRole("combobox"), "工作");
    await user.click(screen.getByText("確認新增"));

    expect(onAdd).toHaveBeenCalledWith("2026-09-05", "買菜", "工作", null);
  });

  it("can select an existing project after expanding", async () => {
    const user = userEvent.setup();
    render(<AddScheduleForm onAdd={() => {}} onCancel={() => {}} />);

    await user.click(screen.getByText("＋ 設定專案類別"));
    expect(await screen.findByText("既有專案")).toBeInTheDocument();

    await user.click(screen.getByText("既有專案"));
    expect(screen.getByText("專案：既有專案")).toBeInTheDocument();
  });

  it("can create a new project from typed text", async () => {
    const user = userEvent.setup();
    render(<AddScheduleForm onAdd={() => {}} onCancel={() => {}} />);

    await user.click(screen.getByText("＋ 設定專案類別"));
    await screen.findByPlaceholderText("搜尋或輸入新專案名稱");
    await user.type(screen.getByPlaceholderText("搜尋或輸入新專案名稱"), "新專案");
    await user.click(screen.getByText("建立「新專案」"));

    expect(api.createProject).toHaveBeenCalledWith("新專案");
    expect(screen.getByText("專案：新專案")).toBeInTheDocument();
  });
});
