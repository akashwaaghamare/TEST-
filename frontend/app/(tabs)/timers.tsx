import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";

import { COLORS, RADIUS, SPACING } from "@/src/theme";
import {
  createTimer,
  deleteTimer,
  fireTimer,
  getSettings,
  listTimers,
  Settings,
  Timer,
  updateTimer,
} from "@/src/api";
import { sendMotorSms } from "@/src/sms";
import { useToast } from "@/src/toast";

function fmtRemaining(s: number): string {
  if (s <= 0) return "00:00:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export default function Timers() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [timers, setTimers] = useState<Timer[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [now, setNow] = useState(Date.now());
  const [modalOpen, setModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newAction, setNewAction] = useState<"start" | "stop">("start");
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("5");
  const [seconds, setSeconds] = useState("0");
  const firedRef = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const [t, s] = await Promise.all([listTimers(), getSettings()]);
      setTimers(t);
      setSettings(s);
    } catch {
      setTimers([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Auto-fire timers whose fire_at has passed
  useEffect(() => {
    if (!timers || !settings) return;
    timers.forEach(async (t) => {
      if (!t.enabled || t.fired) return;
      const remaining = Math.floor((new Date(t.fire_at).getTime() - now) / 1000);
      if (remaining <= 0 && !firedRef.current.has(t.id)) {
        firedRef.current.add(t.id);
        try {
          const cmd = t.action === "start" ? settings.cmd_on : settings.cmd_off;
          await sendMotorSms(t.action, settings.gsm_number, cmd);
          await fireTimer(t.id);
          toast.show(`Timer "${t.label}" fired → ${t.action.toUpperCase()}`, "success");
          load();
        } catch {
          /* ignore */
        }
      }
    });
  }, [now, timers, settings, load, toast]);

  const handleAdd = async () => {
    const h = parseInt(hours || "0", 10);
    const m = parseInt(minutes || "0", 10);
    const s = parseInt(seconds || "0", 10);
    const total = h * 3600 + m * 60 + s;
    if (total <= 0) {
      toast.show("Delay must be greater than zero", "error");
      return;
    }
    const label = newLabel.trim() || `${newAction === "start" ? "Auto Start" : "Auto Stop"} ${fmtRemaining(total)}`;
    try {
      await createTimer(label, newAction, total);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.show("Timer created", "success");
      setModalOpen(false);
      setNewLabel("");
      setHours("0");
      setMinutes("5");
      setSeconds("0");
      setNewAction("start");
      load();
    } catch {
      toast.show("Failed to create timer", "error");
    }
  };

  const handleDelete = async (id: string) => {
    await deleteTimer(id);
    toast.show("Timer removed", "info");
    load();
  };

  const handleToggle = async (t: Timer, val: boolean) => {
    await updateTimer(t.id, { enabled: val });
    load();
  };

  const sortedTimers = useMemo(() => {
    if (!timers) return [];
    return [...timers].sort((a, b) => {
      if (a.fired !== b.fired) return a.fired ? 1 : -1;
      if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
      return new Date(a.fire_at).getTime() - new Date(b.fire_at).getTime();
    });
  }, [timers]);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="timers-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>TIMERS</Text>
        <Text style={styles.headerSubtitle}>Schedule motor start / stop commands</Text>
      </View>

      {timers === null ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.brandPrimary} />
        </View>
      ) : sortedTimers.length === 0 ? (
        <View style={styles.center} testID="timers-empty">
          <MaterialCommunityIcons name="timer-sand-empty" size={56} color={COLORS.onSurfaceTertiary} />
          <Text style={styles.emptyTitle}>No active timers</Text>
          <Text style={styles.emptySubtitle}>
            Tap the + button to schedule a motor START or STOP command.
          </Text>
        </View>
      ) : (
        <FlatList
          data={sortedTimers}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + 120, gap: SPACING.md }}
          renderItem={({ item }) => {
            const remaining = Math.max(0, Math.floor((new Date(item.fire_at).getTime() - now) / 1000));
            const isStart = item.action === "start";
            const expired = item.fired || (remaining <= 0 && item.enabled === false);
            return (
              <View style={styles.card} testID={`timer-card-${item.id}`}>
                <View style={styles.cardHeader}>
                  <View style={[styles.actionBadge, { backgroundColor: isStart ? COLORS.success : COLORS.error }]}>
                    <MaterialCommunityIcons
                      name={isStart ? "play" : "stop"}
                      size={14}
                      color={isStart ? COLORS.onSuccess : COLORS.onError}
                    />
                    <Text style={[styles.actionBadgeText, { color: isStart ? COLORS.onSuccess : COLORS.onError }]}>
                      {item.action.toUpperCase()}
                    </Text>
                  </View>
                  <Pressable onPress={() => handleDelete(item.id)} hitSlop={8} testID={`timer-delete-${item.id}`}>
                    <MaterialCommunityIcons name="trash-can-outline" size={20} color={COLORS.onSurfaceTertiary} />
                  </Pressable>
                </View>
                <Text style={styles.cardLabel} numberOfLines={1}>{item.label}</Text>
                <Text style={[styles.cardCountdown, { color: expired ? COLORS.onSurfaceTertiary : COLORS.brandPrimary }]}>
                  {item.fired ? "FIRED" : fmtRemaining(remaining)}
                </Text>
                <View style={styles.cardFooter}>
                  <Text style={styles.cardFireAt}>
                    Fires at {new Date(item.fire_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </Text>
                  <Switch
                    testID={`timer-toggle-${item.id}`}
                    value={item.enabled && !item.fired}
                    disabled={item.fired}
                    onValueChange={(v) => handleToggle(item, v)}
                    trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandPrimary }}
                    thumbColor={COLORS.onSurface}
                  />
                </View>
              </View>
            );
          }}
        />
      )}

      <Pressable
        style={[styles.fab, { bottom: insets.bottom + 80 }]}
        onPress={() => setModalOpen(true)}
        testID="add-timer-fab"
      >
        <MaterialCommunityIcons name="plus" size={28} color={COLORS.onBrandPrimary} />
      </Pressable>

      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalRoot}
        >
          <Pressable style={styles.backdrop} onPress={() => setModalOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + SPACING.lg }]} testID="add-timer-sheet">
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>NEW TIMER</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >

            <Text style={styles.label}>Label (optional)</Text>
            <TextInput
              style={styles.input}
              value={newLabel}
              onChangeText={setNewLabel}
              placeholder="Morning irrigation"
              placeholderTextColor={COLORS.onSurfaceTertiary}
              testID="timer-label-input"
            />

            <Text style={styles.label}>Action</Text>
            <View style={styles.actionRow}>
              {(["start", "stop"] as const).map((a) => {
                const sel = newAction === a;
                return (
                  <Pressable
                    key={a}
                    onPress={() => setNewAction(a)}
                    testID={`timer-action-${a}`}
                    style={[
                      styles.actionOption,
                      {
                        backgroundColor: sel ? COLORS.brandPrimary : COLORS.surfaceSecondary,
                        borderColor: sel ? COLORS.brandPrimary : COLORS.border,
                      },
                    ]}
                  >
                    <Text style={[styles.actionOptionText, { color: sel ? COLORS.onBrandPrimary : COLORS.onSurface }]}>
                      {a === "start" ? "START MOTOR" : "STOP MOTOR"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>Delay (fires after)</Text>
            <View style={styles.delayRow}>
              <DelayBox label="HRS" value={hours} setValue={setHours} testID="timer-hours" />
              <DelayBox label="MIN" value={minutes} setValue={setMinutes} testID="timer-minutes" />
              <DelayBox label="SEC" value={seconds} setValue={setSeconds} testID="timer-seconds" />
            </View>

            <Pressable
              style={styles.submitBtn}
              onPress={handleAdd}
              testID="timer-submit-button"
            >
              <Text style={styles.submitBtnText}>CREATE TIMER</Text>
            </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function DelayBox({
  label,
  value,
  setValue,
  testID,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  testID: string;
}) {
  return (
    <View style={styles.delayBox}>
      <TextInput
        style={styles.delayInput}
        keyboardType="number-pad"
        value={value}
        onChangeText={(t) => setValue(t.replace(/[^0-9]/g, ""))}
        maxLength={3}
        testID={testID}
      />
      <Text style={styles.delayBoxLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: { color: COLORS.onSurface, fontSize: 22, fontWeight: "800", letterSpacing: 1 },
  headerSubtitle: { color: COLORS.onSurfaceTertiary, fontSize: 12, marginTop: 4 },

  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl, gap: SPACING.sm },
  emptyTitle: { color: COLORS.onSurface, fontSize: 17, fontWeight: "700", marginTop: SPACING.md },
  emptySubtitle: { color: COLORS.onSurfaceTertiary, fontSize: 13, textAlign: "center", maxWidth: 280 },

  card: {
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  actionBadge: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    alignItems: "center",
  },
  actionBadgeText: { fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  cardLabel: { color: COLORS.onSurfaceSecondary, fontSize: 13, marginTop: SPACING.sm },
  cardCountdown: { fontSize: 36, fontWeight: "900", letterSpacing: 2, marginTop: 4 },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: SPACING.sm,
  },
  cardFireAt: { color: COLORS.onSurfaceTertiary, fontSize: 12 },

  fab: {
    position: "absolute",
    right: SPACING.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },

  modalRoot: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    backgroundColor: COLORS.surfaceSecondary,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: COLORS.borderStrong,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: SPACING.md,
  },
  sheetTitle: { color: COLORS.onSurface, fontSize: 16, fontWeight: "800", letterSpacing: 2, marginBottom: SPACING.lg },
  label: {
    color: COLORS.onSurfaceTertiary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
    marginBottom: SPACING.sm,
    marginTop: SPACING.md,
  },
  input: {
    height: 48,
    backgroundColor: COLORS.surfaceTertiary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    color: COLORS.onSurface,
    fontSize: 15,
  },
  actionRow: { flexDirection: "row", gap: SPACING.sm },
  actionOption: {
    flex: 1,
    height: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  actionOptionText: { fontSize: 13, fontWeight: "800", letterSpacing: 1 },

  delayRow: { flexDirection: "row", gap: SPACING.sm },
  delayBox: { flex: 1, alignItems: "center" },
  delayInput: {
    width: "100%",
    height: 64,
    textAlign: "center",
    backgroundColor: COLORS.surfaceTertiary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    color: COLORS.onSurface,
    fontSize: 28,
    fontWeight: "800",
  },
  delayBoxLabel: { color: COLORS.onSurfaceTertiary, fontSize: 10, marginTop: 4, letterSpacing: 1.5, fontWeight: "700" },

  submitBtn: {
    marginTop: SPACING.xl,
    height: 52,
    backgroundColor: COLORS.brandPrimary,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnText: { color: COLORS.onBrandPrimary, fontSize: 15, fontWeight: "800", letterSpacing: 1.5 },
});
