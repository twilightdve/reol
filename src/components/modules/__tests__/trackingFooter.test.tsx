import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import TrackingFooter, { tabForPath } from "../trackingFooter";
import routeReducer from "../../../redux/slices/routeSlice";
import { ROUTE_NAMES } from "../../../types/common";

// Gatsby navigate をモック化（ROUTE_PATHS のルートで利用される）
const mockNavigate = jest.fn();
jest.mock("gatsby", () => ({
  __esModule: true,
  navigate: (...args: unknown[]) => mockNavigate(...args),
}));

// モックストアの作成
const createMockStore = (initialState = {}) => {
  return configureStore({
    reducer: {
      route: routeReducer,
    },
    preloadedState: {
      route: { currentRoute: "HOME" },
      ...initialState,
    },
  });
};

const renderWithStore = (
  component: React.ReactElement,
  store = createMockStore()
) => {
  return render(<Provider store={store}>{component}</Provider>);
};

describe("TrackingFooter", () => {
  // Jest環境でのwindowオブジェクトモック
  const mockLocation = {
    pathname: "/",
    href: "",
  };
  const mockPushState = jest.fn();
  const mockScrollTo = jest.fn();

  beforeEach(() => {
    // 既存のモックをクリア
    jest.clearAllMocks();

    // locationのモック（より安全な方法）
    delete (window as any).location;
    (window as any).location = mockLocation;

    // historyのモック
    delete (window as any).history;
    (window as any).history = {
      pushState: mockPushState,
    };

    // scrollToのモック
    window.scrollTo = mockScrollTo;
  });

  test("renders all navigation items", () => {
    renderWithStore(<TrackingFooter />);

    // 表示も読み上げも元の名前(短縮表示の DISCO は 2026-11-14 にやめた)
    ROUTE_NAMES.forEach((route) => {
      expect(screen.getByLabelText(`Navigate to ${route} section`)).toBeInTheDocument();
      expect(screen.getByText(route)).toBeInTheDocument();
    });
  });

  test("highlights current route", () => {
    const store = createMockStore({
      route: { currentRoute: "DISCOGRAPHY" },
    });

    renderWithStore(<TrackingFooter />, store);

    const activeItem = screen.getByLabelText("Navigate to DISCOGRAPHY section");
    expect(activeItem).toHaveAttribute("aria-selected", "true");
    expect(activeItem).toHaveClass("text-bx-yellow");
  });

  test("handles navigation on click", () => {
    const store = createMockStore();
    renderWithStore(<TrackingFooter />, store);

    const discographyButton = screen.getByLabelText(
      "Navigate to DISCOGRAPHY section"
    );
    fireEvent.click(discographyButton);

    expect(mockScrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: "smooth",
    });
    // DISCOGRAPHY は /discography/ ページに切り出されたので Gatsby navigate が呼ばれる
    expect(mockNavigate).toHaveBeenCalledWith("/discography/");
  });

  test("handles keyboard navigation", () => {
    const store = createMockStore();
    renderWithStore(<TrackingFooter />, store);

    const homeButton = screen.getByLabelText("Navigate to HOME section");
    fireEvent.keyDown(homeButton, { key: "Enter" });

    expect(mockScrollTo).toHaveBeenCalled();
  });

  test("handles arrow key navigation", () => {
    const store = createMockStore();
    renderWithStore(<TrackingFooter />, store);

    const homeButton = screen.getByLabelText("Navigate to HOME section");
    fireEvent.keyDown(homeButton, { key: "ArrowRight" });

    // 次のルートに移動することを確認
    expect(mockScrollTo).toHaveBeenCalled();
  });

  test("has proper accessibility attributes", () => {
    renderWithStore(<TrackingFooter />);

    const nav = screen.getByRole("navigation");
    expect(nav).toHaveAttribute("aria-label", "Main navigation");

    const tablist = screen.getByRole("tablist");
    expect(tablist).toBeInTheDocument();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(ROUTE_NAMES.length);

    tabs.forEach((tab) => {
      expect(tab).toHaveAttribute("aria-selected");
      expect(tab).toHaveAttribute("aria-label");
    });
  });
});

describe("tabForPath", () => {
  it("パスから現在地のタブを決める(言語の接頭辞は外して見る)", () => {
    expect(tabForPath("/")).toBe("HOME");
    expect(tabForPath("/en/")).toBe("HOME");
    expect(tabForPath("/articles/no-title/")).toBe("READING");
    expect(tabForPath("/live/")).toBe("LIVE");
    expect(tabForPath("/live/kanagawa-2/")).toBe("LIVE");
    expect(tabForPath("/ko/live/tour/reol-oneman-live-2025/")).toBe("LIVE");
    expect(tabForPath("/discography/")).toBe("DISCOGRAPHY");
    expect(tabForPath("/songs/edge/")).toBe("DISCOGRAPHY");
    expect(tabForPath("/place/")).toBe("PLACE");
  });

  it("どのタブにも属さないページは null", () => {
    expect(tabForPath("/search/")).toBeNull();
    expect(tabForPath("/quiz/")).toBeNull();
    expect(tabForPath("/on-this-day/")).toBeNull();
  });
});
