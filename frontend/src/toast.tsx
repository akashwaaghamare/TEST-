import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { COLORS, RADIUS, SPACING } from "./theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type ToastKind = "success" | "error" | "info";
type Toast = { id: number; message: string; kind: ToastKind };

const ToastCtx = createContext<{ show: (msg: string, kind?: ToastKind) => void }>({
  show: () => {},
});

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();
  const idRef = useRef(0);

  const show = useCallback((message: string, kind: ToastKind = "info") => {
    idRef.current += 1;
    setToast({ id: idRef.current, message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    const t = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }).start(() =>
        setToast(null)
      );
    }, 2500);
    return () => clearTimeout(t);
  }, [toast, opacity]);

  const bg =
    toast?.kind === "success"
      ? COLORS.success
      : toast?.kind === "error"
        ? COLORS.error
        : COLORS.surfaceTertiary;
  const fg =
    toast?.kind === "success"
      ? COLORS.onSuccess
      : toast?.kind === "error"
        ? COLORS.onError
        : COLORS.onSurface;
  const icon: any =
    toast?.kind === "success"
      ? "check-circle"
      : toast?.kind === "error"
        ? "alert-circle"
        : "information";

  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      {toast && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            { backgroundColor: bg, opacity, top: insets.top + 12 },
          ]}
          testID="app-toast"
        >
          <MaterialCommunityIcons name={icon} size={20} color={fg} />
          <Text style={[styles.toastText, { color: fg }]} numberOfLines={2}>
            {toast.message}
          </Text>
        </Animated.View>
      )}
    </ToastCtx.Provider>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    left: SPACING.lg,
    right: SPACING.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
    zIndex: 9999,
    elevation: 9999,
  },
  toastText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },
});
