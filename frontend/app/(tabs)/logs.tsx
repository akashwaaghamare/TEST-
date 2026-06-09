import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";

import { COLORS, RADIUS, SPACING } from "@/src/theme";
import { clearLogs, listLogs, LogEntry } from "@/src/api";
import { useToast } from "@/src/toast";

const FILTERS: { id: string; label: string }[] = [
  { id: "all", label: "All" },
  { id: "manual", label: "SMS" },
  { id: "timer", label: "Timer" },
  { id: "auto", label: "Auto" },
  { id: "errors", label: "Errors" },
];

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} · ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
}

function iconForEvent(ev: string): any {
  if (ev === "motor_on") return "play-circle";
  if (ev === "motor_off") return "stop-circle";
  if (ev === "timer_triggered" || ev === "timer_created") return "timer";
  if (ev === "auto_switch") return "auto-fix";
  if (ev === "error") return "alert-circle";
  return "message-text";
}

export default function Logs() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [logs, setLogs] = useState<LogEntry[] | null>(null);
  const [filter, setFilter] = useState("all");

  const load = useCallback(async (f: string) => {
    setLogs(null);
    try {
      const data = await listLogs(f);
      setLogs(data);
    } catch {
      setLogs([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(filter);
    }, [filter, load])
  );

  const handleClear = async () => {
    try {
      await clearLogs();
      toast.show("Logs cleared", "success");
      load(filter);
    } catch {
      toast.show("Failed to clear logs", "error");
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="logs-screen">
      {/* Sticky header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>ACTIVITY LOG</Text>
          <Pressable
            onPress={handleClear}
            style={styles.clearBtn}
            testID="clear-logs-button"
            hitSlop={8}
          >
            <MaterialCommunityIcons name="broom" size={18} color={COLORS.onSurfaceSecondary} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRowContent}
          style={styles.chipRow}
        >
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
                testID={`log-filter-${f.id}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? COLORS.brandPrimary : COLORS.surfaceSecondary,
                    borderColor: active ? COLORS.brandPrimary : COLORS.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? COLORS.onBrandPrimary : COLORS.onSurfaceSecondary },
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {logs === null ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.brandPrimary} />
        </View>
      ) : logs.length === 0 ? (
        <View style={styles.center} testID="logs-empty">
          <MaterialCommunityIcons name="clipboard-text-outline" size={56} color={COLORS.onSurfaceTertiary} />
          <Text style={styles.emptyTitle}>No activity recorded yet</Text>
          <Text style={styles.emptySubtitle}>
            Motor commands, timer fires and auto-switch events will appear here.
          </Text>
        </View>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: SPACING.lg, paddingBottom: insets.bottom + 80 }}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          renderItem={({ item }) => {
            const isErr = item.event === "error";
            return (
              <View style={styles.logRow} testID={`log-item-${item.id}`}>
                <View
                  style={[
                    styles.logIcon,
                    {
                      backgroundColor: isErr ? COLORS.error : COLORS.brandTertiary,
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={iconForEvent(item.event)}
                    size={20}
                    color={isErr ? COLORS.onError : COLORS.onBrandTertiary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.logMessage} numberOfLines={2}>
                    {item.message}
                  </Text>
                  <View style={styles.logMeta}>
                    <Text style={styles.logMetaText}>{formatTime(item.timestamp)}</Text>
                    <View style={styles.logBadge}>
                      <Text style={styles.logBadgeText}>{item.source.toUpperCase()}</Text>
                    </View>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: { color: COLORS.onSurface, fontSize: 22, fontWeight: "800", letterSpacing: 1 },
  clearBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  chipRow: { marginTop: SPACING.md, marginHorizontal: -SPACING.lg, height: 44 },
  chipRowContent: { paddingHorizontal: SPACING.lg, gap: SPACING.sm, alignItems: "center" },
  chip: {
    height: 36,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    flexShrink: 0,
  },
  chipText: { fontSize: 13, fontWeight: "700" },

  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl, gap: SPACING.sm },
  emptyTitle: { color: COLORS.onSurface, fontSize: 17, fontWeight: "700", marginTop: SPACING.md },
  emptySubtitle: { color: COLORS.onSurfaceTertiary, fontSize: 13, textAlign: "center", maxWidth: 280 },

  logRow: { flexDirection: "row", gap: SPACING.md, paddingVertical: SPACING.md, alignItems: "flex-start" },
  logIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  logMessage: { color: COLORS.onSurface, fontSize: 14, fontWeight: "600" },
  logMeta: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, marginTop: 4 },
  logMetaText: { color: COLORS.onSurfaceTertiary, fontSize: 11 },
  logBadge: {
    backgroundColor: COLORS.surfaceTertiary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  logBadgeText: { color: COLORS.onSurfaceSecondary, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  divider: { height: 1, backgroundColor: COLORS.divider, marginLeft: 52 },
});
