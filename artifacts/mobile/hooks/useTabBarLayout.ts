// Shared geometry for the full-width bottom navigation and safe-area clearance.
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const TAB_BAR_HEIGHT = 68;
const CONTENT_GAP = 16;

export interface TabBarLayout {
  tabBarBottom: number;
  tabBarHeight: number;
  /** The bar is in the layout flow, so only a gap is needed above it. */
  tabBarInset: number;
  contentBottomPadding: number;
}

export function useTabBarLayout(): TabBarLayout {
  const insets = useSafeAreaInsets();
  const tabBarBottom = Platform.OS === "web" ? 0 : insets.bottom;
  return {
    tabBarBottom,
    tabBarHeight: TAB_BAR_HEIGHT + tabBarBottom,
    tabBarInset: 0,
    contentBottomPadding: CONTENT_GAP,
  };
}
