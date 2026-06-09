import * as SMS from "expo-sms";
import { Platform } from "react-native";
import { motorAction } from "./api";

export type SmsCmd = "start" | "stop" | "auto_on" | "auto_off" | "status";

/**
 * Open native SMS composer to send a command to the GSM module.
 * Records the action on the backend regardless of whether the user actually sends.
 */
export async function sendMotorSms(
  cmd: SmsCmd,
  gsmNumber: string,
  commandText: string
): Promise<{ available: boolean; result?: SMS.SMSResponse }> {
  // Always record the attempt on backend
  if (cmd === "start") await motorAction("start", "manual").catch(() => null);
  if (cmd === "stop") await motorAction("stop", "manual").catch(() => null);
  if (cmd === "auto_on") await motorAction("auto_on", "manual").catch(() => null);
  if (cmd === "auto_off") await motorAction("auto_off", "manual").catch(() => null);

  if (Platform.OS === "web") {
    return { available: false };
  }

  const isAvailable = await SMS.isAvailableAsync();
  if (!isAvailable || !gsmNumber) {
    return { available: false };
  }

  const result = await SMS.sendSMSAsync([gsmNumber], commandText);
  return { available: true, result };
}
