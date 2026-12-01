import { useEffect, useRef } from "react";
import { ScrollView, type LayoutChangeEvent } from "react-native";
import { isSettingsSection, type SettingsSectionId } from "@/lib/settingsDrawer";

/** Follow initial layout changes, then leave scrolling under the user's control. */
export function useSettingsSectionNavigation(value: unknown) {
  const section = isSettingsSection(value) ? value : null;
  const settingsScroll = useRef<ScrollView>(null);
  const positions = useRef<Partial<Record<SettingsSectionId, number>>>({});
  const lastScroll = useRef<{ section: string; y: number } | null>(null);
  const frame = useRef<number | null>(null);
  const userScrolled = useRef(false);
  const target = useRef(section); target.current = section;
  const scheduleSectionScroll = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const current = target.current;
      if (!settingsScroll.current || !current || userScrolled.current || positions.current[current] === undefined) return;
      const y = Math.max(0, positions.current[current]! - 12);
      if (lastScroll.current?.section === current && lastScroll.current.y === y) return;
      settingsScroll.current.scrollTo({ y, animated: false });
      lastScroll.current = { section: current, y };
    });
  };
  useEffect(() => {
    lastScroll.current = null;userScrolled.current = false;scheduleSectionScroll();
  }, [section]);
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);
  const recordSection = (id: SettingsSectionId) => (event: LayoutChangeEvent) => {
    positions.current[id] = event.nativeEvent.layout.y;scheduleSectionScroll();
  };
  return { section, settingsScroll, recordSection, scheduleSectionScroll, onSettingsScrollBeginDrag: () => { userScrolled.current = true; } };
}
