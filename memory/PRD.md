# AgroMotor GSM Controller - PRD

## Problem
Build a mobile app to control an Arduino + GSM module that switches a motor on/off, displays live motor status and current, keeps an activity log, supports scheduled timers, and an auto-switch feature (overcurrent / dry-run protection).

## User Flow (SMS-based)
- User configures the GSM module's SIM phone number and command codes (e.g., "MOTOR ON", "MOTOR OFF") in Settings.
- From the Dashboard, tapping START/STOP launches the native SMS composer pre-filled with the command, addressed to the GSM number.
- All actions are recorded on the backend (logs, motor state) regardless of whether the SMS is actually sent.
- Timers schedule a future SMS command (countdown runs in-app; fires the SMS + records when zero is reached while the app is open).

## Stack
- Frontend: Expo Router (SDK 54), React Native 0.81, MaterialCommunityIcons, expo-image, expo-linear-gradient, expo-haptics, expo-sms.
- Backend: FastAPI + Motor (async MongoDB).
- Design: "7 Dark-First Utility" personality — slate dark surfaces, rust/orange brand (#FF6B35).

## Screens
1. **Dashboard** — Hero with motor coil image, live current gauge with overcurrent bar, signal strength pill, status pill (RUNNING/IDLE), Auto-Switch + Dry-Run toggles, sticky START/STOP CTA.
2. **Logs** — Filter chips (All / SMS / Timer / Auto / Errors). Event list with icon, message, source badge, timestamp. Clear-all button.
3. **Timers** — Card grid of scheduled timers with live countdown, action badge (START/STOP), enable toggle, delete. FAB → add timer modal (label, action, h/m/s).
4. **Settings** — GSM phone number, 5 SMS command codes, overcurrent threshold. Save button only enabled when dirty.

## API
- `GET/PUT /api/settings`
- `GET/PUT /api/motor/state`
- `POST /api/motor/action` (start | stop | auto_on | auto_off)
- `GET/POST/DELETE /api/logs`
- `GET/POST/PUT/DELETE /api/timers`, `POST /api/timers/{id}/fire`

## Notes
- SMS sending uses `expo-sms` which opens the native composer (no Twilio cost). On web preview, only the backend action is recorded.
- No auth (single-user personal use, per package id `com.chai0410.smsapp`).
- Motor state is updated optimistically when commands are dispatched (simulated 5.2A baseline current on start). Real GSM module status would update the state via a separate channel later.
