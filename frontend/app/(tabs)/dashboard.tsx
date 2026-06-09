import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";

import { COLORS, IMAGES, RADIUS, SPACING } from "@/src/theme";
import {
  getSettings,
  getState,
  MotorState,
  Settings,
  updateSettings,
} from "@/src/api";
import { sendMotorSms } from "@/src/sms";
import { useToast } from "@/src/toast";

export default function Dashboard() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [state, setState] = useState<MotorState | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([getState(), getSettings()]);
      setState(s);
      setSettings(c);
    } catch {
      toast.show("Failed to load motor status", "error");
    }
  }, [toast]);

  useFocusEffect(
    useCallback(() => {
      load();
      const id = setInterval(load, 5000);
      return () => clearInterval(id);
    }, [load])
  );

  const handleToggleMotor = async () => {
    if (!state || !settings || busy) return;
    setBusy(true);
    const action = state.running ? "stop" : "start";
    const cmd = state.running ? settings.cmd_off : settings.cmd_on;
    Haptics.impactAsync(
      state.running
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Heavy
    );
    try {
      const res = await sendMotorSms(action, settings.gsm_number, cmd);
      await load();
      if (res.available) {
        toast.show(`SMS "${cmd}" sent to ${settings.gsm_number}`, "success");
      } else if (!settings.gsm_number) {
        toast.show("Set GSM number in Settings to send SMS", "info");
      } else {
        toast.show(`Action recorded (SMS unavailable on this device)`, "info");
      }
    } catch {
      toast.show("Failed to send command", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAutoSwitch = async (val: boolean) => {
    if (!settings) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const cmd = val ? settings.cmd_auto_on : settings.cmd_auto_off;
      await sendMotorSms(val ? "auto_on" : "auto_off", settings.gsm_number, cmd);
      const updated = await updateSettings({ auto_switch_enabled: val });
      setSettings(updated);
      toast.show(`Auto-switch ${val ? "ENABLED" : "DISABLED"}`, "success");
    } catch {
      toast.show("Failed to update auto-switch", "error");
    }
  };

  if (!state || !settings) {
    return (
      <View style={[styles.loadingContainer, { paddingTop: insets.top }]} testID="dashboard-loading">
        <ActivityIndicator size="large" color={COLORS.brandPrimary} />
        <Text style={styles.loadingText}>CONNECTING TO GSM...</Text>
      </View>
    );
  }

  const running = state.running;
  const ampsColor = state.current_amps > settings.overcurrent_limit ? COLORS.error : running ? COLORS.brandPrimary : COLORS.onSurfaceTertiary;
  const signalBars = Math.max(0, Math.min(5, state.signal_strength));

  return (
    <View style={styles.root} testID="dashboard-screen">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 140 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* HERO */}
        <View style={[styles.hero, { paddingTop: insets.top }]}>
          <Image
            source={{ uri: IMAGES.dashboardHero }}
            style={StyleSheet.absoluteFillObject}
            contentFit="cover"
          />
          <LinearGradient
            colors={["rgba(16,17,20,0.4)", "rgba(16,17,20,0.85)", "rgba(16,17,20,1)"]}
            style={StyleSheet.absoluteFillObject}
          />

          {/* Top bar */}
          <View style={styles.topBar}>
            <View>
              <Text style={styles.appTitle}>AGROMOTOR</Text>
              <Text style={styles.appSubtitle}>GSM Controller</Text>
            </View>
            <View style={styles.signalBox} testID="signal-strength">
              <MaterialCommunityIcons
                name="access-point"
                size={14}
                color={signalBars > 0 ? COLORS.success : COLORS.onSurfaceTertiary}
              />
              <Text style={styles.signalText}>{signalBars}/5</Text>
            </View>
          </View>

          {/* Status pill */}
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusPill,
                { backgroundColor: running ? COLORS.success : COLORS.surfaceTertiary },
              ]}
              testID="motor-status-pill"
            >
              <View
                style={[styles.statusDot, { backgroundColor: running ? COLORS.onSuccess : COLORS.onSurfaceTertiary }]}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: running ? COLORS.onSuccess : COLORS.onSurface },
                ]}
              >
                {running ? "MOTOR RUNNING" : "MOTOR IDLE"}
              </Text>
            </View>
          </View>

          {/* Big Amps */}
          <View style={styles.ampsBlock}>
            <Text style={styles.ampsLabel}>LIVE CURRENT</Text>
            <View style={styles.ampsRow}>
              <Text style={[styles.ampsValue, { color: ampsColor }]} testID="amps-value">
                {state.current_amps.toFixed(1)}
              </Text>
              <Text style={styles.ampsUnit}>A</Text>
            </View>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${Math.min(100, (state.current_amps / Math.max(1, settings.overcurrent_limit)) * 100)}%`,
                    backgroundColor: ampsColor,
                  },
                ]}
              />
            </View>
            <Text style={styles.barCaption}>
              Limit: {settings.overcurrent_limit.toFixed(1)}A · Voltage: {state.voltage.toFixed(0)}V
            </Text>
          </View>
        </View>

        {/* MODULES */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>CONTROLS</Text>

          <View style={styles.module} testID="auto-switch-card">
            <View style={styles.moduleLeft}>
              <View style={[styles.iconCircle, { backgroundColor: COLORS.brandTertiary }]}>
                <MaterialCommunityIcons name="auto-fix" size={22} color={COLORS.onBrandTertiary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.moduleTitle}>Auto-Switch</Text>
                <Text style={styles.moduleSubtitle}>
                  Cut motor on overcurrent / dry-run
                </Text>
              </View>
            </View>
            <Switch
              testID="auto-switch-toggle"
              value={settings.auto_switch_enabled}
              onValueChange={handleAutoSwitch}
              trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandPrimary }}
              thumbColor={COLORS.onSurface}
            />
          </View>

          <View style={styles.module}>
            <View style={styles.moduleLeft}>
              <View style={[styles.iconCircle, { backgroundColor: COLORS.brandTertiary }]}>
                <MaterialCommunityIcons name="shield-alert-outline" size={22} color={COLORS.onBrandTertiary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.moduleTitle}>Dry-Run Protection</Text>
                <Text style={styles.moduleSubtitle}>Stop when current too low</Text>
              </View>
            </View>
            <Switch
              testID="dry-run-toggle"
              value={settings.dry_run_protection}
              onValueChange={async (v) => {
                const u = await updateSettings({ dry_run_protection: v });
                setSettings(u);
              }}
              trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandPrimary }}
              thumbColor={COLORS.onSurface}
            />
          </View>

          <View style={styles.module}>
            <View style={styles.moduleLeft}>
              <View style={[styles.iconCircle, { backgroundColor: COLORS.brandTertiary }]}>
                <MaterialCommunityIcons name="sim-outline" size={22} color={COLORS.onBrandTertiary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.moduleTitle}>GSM Number</Text>
                <Text style={styles.moduleSubtitle} numberOfLines={1}>
                  {settings.gsm_number || "Not configured — open Settings"}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky CTA */}
      <View style={[styles.ctaBar, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          testID="motor-toggle-button"
          onPress={handleToggleMotor}
          disabled={busy}
          style={({ pressed }) => [
            styles.ctaButton,
            {
              backgroundColor: running ? COLORS.error : COLORS.brandPrimary,
              opacity: pressed || busy ? 0.85 : 1,
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={COLORS.onBrandPrimary} />
          ) : (
            <>
              <MaterialCommunityIcons
                name={running ? "stop-circle" : "play-circle"}
                size={28}
                color={running ? COLORS.onError : COLORS.onBrandPrimary}
              />
              <Text
                style={[
                  styles.ctaText,
                  { color: running ? COLORS.onError : COLORS.onBrandPrimary },
                ]}
              >
                {running ? "STOP MOTOR" : "START MOTOR"}
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.surface },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.lg,
  },
  loadingText: { color: COLORS.onSurfaceSecondary, letterSpacing: 1.5, fontSize: 13 },

  hero: {
    minHeight: 380,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: SPACING.md,
  },
  appTitle: {
    color: COLORS.onSurface,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 2,
  },
  appSubtitle: { color: COLORS.onSurfaceTertiary, fontSize: 11, letterSpacing: 1.5, marginTop: 2 },
  signalBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.surfaceTertiary,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  signalText: { color: COLORS.onSurface, fontSize: 12, fontWeight: "700" },

  statusRow: { flexDirection: "row", marginTop: SPACING.xxl },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },

  ampsBlock: { marginTop: SPACING.md },
  ampsLabel: { color: COLORS.onSurfaceTertiary, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  ampsRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 4 },
  ampsValue: { fontSize: 84, fontWeight: "900", letterSpacing: -2, lineHeight: 90 },
  ampsUnit: {
    color: COLORS.onSurfaceSecondary,
    fontSize: 28,
    fontWeight: "700",
    marginBottom: 14,
    marginLeft: 6,
  },
  barTrack: {
    height: 6,
    backgroundColor: COLORS.surfaceTertiary,
    borderRadius: RADIUS.pill,
    overflow: "hidden",
    marginTop: SPACING.sm,
  },
  barFill: { height: "100%" },
  barCaption: { color: COLORS.onSurfaceTertiary, fontSize: 12, marginTop: SPACING.sm },

  section: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
  },
  sectionTitle: {
    color: COLORS.onSurfaceTertiary,
    fontSize: 11,
    letterSpacing: 2,
    fontWeight: "800",
    marginBottom: SPACING.md,
  },
  module: {
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.md,
  },
  moduleLeft: { flexDirection: "row", alignItems: "center", gap: SPACING.md, flex: 1 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  moduleTitle: { color: COLORS.onSurface, fontSize: 15, fontWeight: "700" },
  moduleSubtitle: { color: COLORS.onSurfaceTertiary, fontSize: 12, marginTop: 2 },

  ctaBar: {
    position: "absolute",
    bottom: 64,
    left: 0,
    right: 0,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  ctaButton: {
    height: 60,
    borderRadius: RADIUS.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  ctaText: { fontSize: 17, fontWeight: "800", letterSpacing: 1.5 },
});
