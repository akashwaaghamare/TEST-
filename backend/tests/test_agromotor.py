import os, requests, pytest
BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://motor-commander-3.preview.emergentagent.com").rstrip("/") + "/api"

@pytest.fixture(scope="module")
def s():
    sess = requests.Session(); sess.headers.update({"Content-Type":"application/json"}); return sess

def test_root(s):
    r = s.get(f"{BASE}/"); assert r.status_code==200 and r.json().get("status")=="ok"

# Settings
def test_get_settings_default(s):
    r = s.get(f"{BASE}/settings"); assert r.status_code==200
    d = r.json()
    for k in ["gsm_number","cmd_on","cmd_off","cmd_status","cmd_auto_on","cmd_auto_off","overcurrent_limit","dry_run_protection","auto_switch_enabled"]:
        assert k in d

def test_put_settings_persists(s):
    r = s.put(f"{BASE}/settings", json={"gsm_number":"+919999999999","overcurrent_limit":12.5})
    assert r.status_code==200
    g = s.get(f"{BASE}/settings").json()
    assert g["gsm_number"]=="+919999999999" and g["overcurrent_limit"]==12.5

# Motor state + actions
def test_motor_state_default(s):
    r = s.get(f"{BASE}/motor/state"); assert r.status_code==200
    d = r.json(); assert "running" in d and "current_amps" in d

def test_motor_action_start(s):
    r = s.post(f"{BASE}/motor/action", json={"action":"start","source":"manual"})
    assert r.status_code==200
    st = r.json()["state"]; assert st["running"] is True and st["current_amps"]==5.2
    assert r.json()["log"]["event"]=="motor_on"

def test_motor_action_stop(s):
    r = s.post(f"{BASE}/motor/action", json={"action":"stop","source":"manual"})
    st = r.json()["state"]; assert st["running"] is False and st["current_amps"]==0.0
    assert r.json()["log"]["event"]=="motor_off"

def test_motor_action_auto_on_off(s):
    r = s.post(f"{BASE}/motor/action", json={"action":"auto_on","source":"manual"}); assert r.status_code==200
    assert s.get(f"{BASE}/settings").json()["auto_switch_enabled"] is True
    s.post(f"{BASE}/motor/action", json={"action":"auto_off","source":"manual"})
    assert s.get(f"{BASE}/settings").json()["auto_switch_enabled"] is False

def test_motor_action_invalid(s):
    assert s.post(f"{BASE}/motor/action", json={"action":"bad","source":"manual"}).status_code==400

# Logs
def test_logs_sorted_desc(s):
    r = s.get(f"{BASE}/logs"); assert r.status_code==200
    data = r.json(); assert isinstance(data, list) and len(data)>0
    ts = [d["timestamp"] for d in data]; assert ts == sorted(ts, reverse=True)

def test_logs_filter_manual(s):
    r = s.get(f"{BASE}/logs?source=manual"); assert r.status_code==200
    assert all(l["source"]=="manual" for l in r.json())

def test_logs_filter_errors(s):
    r = s.get(f"{BASE}/logs?source=errors"); assert r.status_code==200
    assert all(l["event"]=="error" for l in r.json())

# Timers
def test_timer_crud_and_fire(s):
    r = s.post(f"{BASE}/timers", json={"label":"TEST_t1","action":"start","delay_seconds":60})
    assert r.status_code==200
    t = r.json(); tid=t["id"]; assert t["enabled"] is True and t["fired"] is False
    assert s.put(f"{BASE}/timers/{tid}", json={"enabled":False}).json()["enabled"] is False
    assert s.post(f"{BASE}/timers/{tid}/fire").status_code==200
    fired = next((x for x in s.get(f"{BASE}/timers").json() if x["id"]==tid), None)
    assert fired and fired["fired"] is True
    assert s.delete(f"{BASE}/timers/{tid}").json()["deleted"]==1

def test_logs_clear(s):
    assert s.delete(f"{BASE}/logs").status_code==200
    assert len(s.get(f"{BASE}/logs").json())==0
