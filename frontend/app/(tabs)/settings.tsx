import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";

import { COLORS, IMAGES, RADIUS, SPACING } from "@/src/theme";
import { getSettings, Settings, updateSettings } from "@/src/api";
import { useToast } from "@/src/toast";

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [draft, setDraft] = useState<Settings | null>(null);
  const [original, setOriginal] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await getSettings();
      setDraft(s);
      setOriginal(s);
    } catch {
      toast.show("Failed to load settings", "error");
    }
  }, [toast]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const setField = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setDraft((d) => (d ? { ...d, [k]: v } : d));
  };

  const dirty =
    draft && original && JSON.stringify(draft) !== JSON.stringify(original);

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const updated = await updateSettings(draft);
      setDraft(updated);
      setOriginal(updated);
      toast.show("Configuration saved", "success");
    } catch {
      toast.show("Failed to save configuration", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!draft) {
    return (
      <View style={[styles.root, styles.center]} testID="settings-loading">
        <ActivityIndicator color={COLORS.brandPrimary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.root}
      testID="settings-screen"
    >
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 140 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={[styles.hero, { paddingTop: insets.top + SPACING.lg }]}>
          <Image source={{ uri: IMAGES.settingsHero }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
          <LinearGradient
            colors={["rgba(16,17,20,0.5)", "rgba(16,17,20,0.9)", "rgba(16,17,20,1)"]}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={{ marginTop: SPACING.xl }}>
            <Text style={styles.heroTitle}>CONFIGURATION</Text>
            <Text style={styles.heroSubtitle}>GSM module, command codes & protection thresholds</Text>
          </View>
        </View>

        {/* GSM */}
        <Section title="GSM MODULE">
          <Field
            label="GSM Phone Number"
            icon="sim-outline"
            value={draft.gsm_number}
            onChange={(v) => setField("gsm_number", v)}
            placeholder="+91 98765 43210"
            keyboardType="phone-pad"
            testID="setting-gsm-number"
          />
        </Section>

        {/* SMS Codes */}
        <Section title="SMS COMMAND CODES">
          <Field
            label="Start Motor"
            icon="play-circle-outline"
            value={draft.cmd_on}
            onChange={(v) => setField("cmd_on", v)}
            testID="setting-cmd-on"
          />
          <Field
            label="Stop Motor"
            icon="stop-circle-outline"
            value={draft.cmd_off}
            onChange={(v) => setField("cmd_off", v)}
            testID="setting-cmd-off"
          />
          <Field
            label="Request Status"
            icon="help-circle-outline"
            value={draft.cmd_status}
            onChange={(v) => setField("cmd_status", v)}
            testID="setting-cmd-status"
          />
          <Field
            label="Auto-Switch ON"
            icon="auto-fix"
            value={draft.cmd_auto_on}
            onChange={(v) => setField("cmd_auto_on", v)}
            testID="setting-cmd-auto-on"
          />
          <Field
            label="Auto-Switch OFF"
            icon="auto-fix"
            value={draft.cmd_auto_off}
            onChange={(v) => setField("cmd_auto_off", v)}
            testID="setting-cmd-auto-off"
          />
        </Section>

        {/* Protection */}
        <Section title="PROTECTION THRESHOLDS">
          <Field
            label="Overcurrent Limit (Amps)"
            icon="flash-alert"
            value={String(draft.overcurrent_limit)}
            onChange={(v) => setField("overcurrent_limit", parseFloat(v) || 0)}
            keyboardType="decimal-pad"
            testID="setting-overcurrent"
          />
        </Section>
      </ScrollView>

      <View style={[styles.ctaBar, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          onPress={handleSave}
          disabled={!dirty || saving}
          style={[
            styles.ctaButton,
            { opacity: !dirty || saving ? 0.5 : 1 },
          ]}
          testID="settings-save-button"
        >
          {saving ? (
            <ActivityIndicator color={COLORS.onBrandPrimary} />
          ) : (
            <>
              <MaterialCommunityIcons name="content-save" size={22} color={COLORS.onBrandPrimary} />
              <Text style={styles.ctaText}>SAVE CONFIGURATION</Text>
            </>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function Field({
  label,
  icon,
  value,
  onChange,
  placeholder,
  keyboardType,
  testID,
}: {
  label: string;
  icon: any;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "phone-pad" | "decimal-pad";
  testID?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.fieldInputRow}>
        <MaterialCommunityIcons name={icon} size={18} color={COLORS.onSurfaceTertiary} />
        <TextInput
          style={styles.fieldInput}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={COLORS.onSurfaceTertiary}
          keyboardType={keyboardType || "default"}
          autoCapitalize="characters"
          autoCorrect={false}
          testID={testID}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.surface },
  center: { alignItems: "center", justifyContent: "center" },

  hero: {
    minHeight: 180,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  heroTitle: { color: COLORS.onSurface, fontSize: 26, fontWeight: "800", letterSpacing: 2 },
  heroSubtitle: { color: COLORS.onSurfaceSecondary, fontSize: 13, marginTop: 4 },

  section: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.lg },
  sectionTitle: {
    color: COLORS.onSurfaceTertiary,
    fontSize: 11,
    letterSpacing: 2,
    fontWeight: "800",
    marginBottom: SPACING.md,
  },
  sectionBody: {
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  field: { paddingVertical: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  fieldLabel: { color: COLORS.onSurfaceTertiary, fontSize: 11, fontWeight: "700", letterSpacing: 1.5 },
  fieldInputRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, marginTop: 6 },
  fieldInput: {
    flex: 1,
    height: 38,
    color: COLORS.onSurface,
    fontSize: 15,
    fontWeight: "600",
  },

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
    height: 54,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brandPrimary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  ctaText: { color: COLORS.onBrandPrimary, fontSize: 14, fontWeight: "800", letterSpacing: 1.5 },
});
