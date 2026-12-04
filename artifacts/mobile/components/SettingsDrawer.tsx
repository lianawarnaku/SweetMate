import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, BackHandler, findNodeHandle, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/constants/colors";
import { useAccessibilityPreferences } from "@/hooks/useAccessibilityPreferences";
import { SETTINGS_DRAWER_SECTIONS, settleSettingsSwipe, shouldCaptureSettingsSwipe, type SettingsSectionId } from "@/lib/settingsDrawer";

const DrawerContext = createContext<(() => void) | null>(null);
export const useOpenSettingsDrawer = () => useContext(DrawerContext);

export function SettingsDrawer({ children }: { children: React.ReactNode }) {
  const colors = useTheme(), insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(360, screenWidth * 0.82);
  const { reduceMotion } = useAccessibilityPreferences();
  const pathname = usePathname();
  const progress = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  const openRef = useRef(false), start = useRef(0);
  const closeRef = useRef<View>(null);
  const navigating = useRef(false);
  const closeFallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animationVersion = useRef(0);
  const settle = useCallback((next: boolean) => {
    const version = ++animationVersion.current;
    if (closeFallback.current) clearTimeout(closeFallback.current);
    closeFallback.current = null;
    openRef.current = next;
    if (next) setOpen(true);
    progress.stopAnimation();
    if (reduceMotion) { progress.setValue(Number(next)); setOpen(next); return; }
    if (!next) closeFallback.current = setTimeout(() => {
      if (animationVersion.current === version && !openRef.current) { progress.setValue(0); setOpen(false); }
    }, 400);
    Animated.timing(progress, { toValue: Number(next), duration: 260, useNativeDriver: true }).start(({ finished }) => {
      if (finished && animationVersion.current === version && !next && !openRef.current) {
        if (closeFallback.current) clearTimeout(closeFallback.current);
        closeFallback.current = null;setOpen(false);
      }
    });
  }, [progress, reduceMotion]);
  const show = useCallback(() => { navigating.current = false; settle(true); }, [settle]);
  const close = useCallback(() => settle(false), [settle]);
  useEffect(() => { close(); }, [pathname, close]);
  useEffect(() => {
    if (!open) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => { close(); return true; });
    const timer = setTimeout(() => {
      if (Platform.OS === "web") { closeRef.current?.focus(); return; }
      const handle = findNodeHandle(closeRef.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }, reduceMotion ? 0 : 280);
    return () => { listener.remove(); clearTimeout(timer); };
  }, [open, close, reduceMotion]);
  useEffect(() => () => { progress.stopAnimation(); if (closeFallback.current) clearTimeout(closeFallback.current); }, [progress]);
  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_event, gesture) => shouldCaptureSettingsSwipe(openRef.current, gesture.x0, gesture.dx, gesture.dy, gesture.numberActiveTouches),
    onPanResponderGrant: () => {
      start.current = openRef.current ? 1 : 0;
      if (!openRef.current) navigating.current = false;
      ++animationVersion.current;
      if (closeFallback.current) clearTimeout(closeFallback.current);
      closeFallback.current = null;progress.stopAnimation();setOpen(true);
    },
    onPanResponderMove: (_event, gesture) => progress.setValue(Math.max(0, Math.min(1, start.current + gesture.dx / width))),
    onPanResponderRelease: (_event, gesture) => settle(settleSettingsSwipe(start.current, gesture.dx, gesture.vx, width)),
    onPanResponderTerminate: () => settle(start.current === 1),
    onPanResponderTerminationRequest: () => false,
  }), [progress, settle, width]);
  const select = (section: SettingsSectionId) => {
    if (!openRef.current || navigating.current) return;
    navigating.current = true;close();router.push({ pathname: "/settings", params: { section } });
  };
  const keyboardDismiss = Platform.OS === "web" ? { onKeyDown: (event: { nativeEvent: { key?: string }; preventDefault(): void }) => {
    if (event.nativeEvent.key === "Escape" && openRef.current) { event.preventDefault();close(); }
  } } : {};
  return <DrawerContext.Provider value={show}>
    <View style={{ flex: 1, overflow: "hidden", backgroundColor: colors.background }} {...responder.panHandlers}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) }] }}
        pointerEvents={open ? "none" : "auto"} accessibilityElementsHidden={open} importantForAccessibility={open ? "no-hide-descendants" : "auto"} aria-hidden={open}>
        {children}
      </Animated.View>
      {open && <View style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={close} {...keyboardDismiss}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close settings menu" onPress={close}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#000", opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 0.24] }) }]} />
        </Pressable>
        <Animated.View style={[styles.panel, { width, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, backgroundColor: colors.background,
          borderRightColor: colors.border, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>Settings</Text>
            <Pressable ref={closeRef} onPress={close} accessibilityRole="button" accessibilityLabel="Close settings drawer" style={styles.close}>
              <Text style={{ fontFamily: "Inter_400Regular", fontSize: 28, color: colors.mutedForeground }}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.items} showsVerticalScrollIndicator={false}>
            {SETTINGS_DRAWER_SECTIONS.map((section, index) => <Pressable key={section.id} accessibilityRole="button" accessibilityLabel={`Open ${section.label} settings`}
              onPress={() => select(section.id)} style={({ pressed }) => [styles.item, { backgroundColor: pressed ? colors.muted : "transparent", borderBottomColor: colors.textSecondary, borderBottomWidth: index === SETTINGS_DRAWER_SECTIONS.length - 1 ? 0 : 2 }]}>
              <Text style={[styles.label, { color: colors.foreground }]}>{section.label}</Text>
            </Pressable>)}
          </ScrollView>
        </Animated.View>
      </View>}
    </View>
  </DrawerContext.Provider>;
}
const styles = StyleSheet.create({
  panel: { position: "absolute", top: 0, bottom: 0, left: 0, borderRightWidth: StyleSheet.hairlineWidth },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingBottom: 20 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 28, includeFontPadding: false },
  close: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  items: { paddingHorizontal: 20, paddingBottom: 24 },
  item: { minHeight: 70, justifyContent: "center", paddingHorizontal: 4, paddingVertical: 18 },
  label: { fontFamily: "Inter_400Regular", fontSize: 22, lineHeight: 28, includeFontPadding: false },
});
