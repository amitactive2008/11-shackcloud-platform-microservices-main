#!/usr/bin/env bash
# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# END-TO-END SMOKE TEST: drives the whole event chain through the api-gateway, like a user would:
#   win a quote -> engagement + client -> provisioning job -> resources in inventory + invoice -> issue invoice -> emails
# Run it after ./scripts/start-all.sh:      ./scripts/smoke-test.sh
# Exit code 0 = every check passed.
GATEWAY=${GATEWAY_URL:-http://localhost:9000} MAILPIT=${MAILPIT_URL:-http://localhost:8025} python3 - <<'PY'
import json, os, sys, time, urllib.error, urllib.request

GW, MAIL = os.environ["GATEWAY"], os.environ["MAILPIT"]
failed = []

def call(method, path, token=None, body=None, base=None):
    req = urllib.request.Request((base or GW) + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"null")
        except ValueError:
            return e.code, None
    except OSError as e:
        return 0, {"error": str(e)}

def rows(path, token):
    """GET a list; anything else (an error body, a down service) counts as an empty list."""
    status, body = call("GET", path, token)
    return body if status == 200 and isinstance(body, list) else []

def check(name, ok, detail=""):
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{('  - ' + detail) if detail else ''}")
    if not ok:
        failed.append(name)
    return ok

def wait_for(what, fn, seconds=60):
    end = time.time() + seconds
    while time.time() < end:
        result = fn()
        if result:
            return result
        time.sleep(2)
    return None

def login(user):
    status, body = call("POST", "/api/auth/login", body={"username": user, "password": "shack123"})
    check(f"login as {user}", status == 200, f"HTTP {status}")
    return (body or {}).get("token")

print("\n1. Platform health")
status, h = call("GET", "/api/health")
if not check("api-gateway answers /api/health", status == 200, f"HTTP {status}"):
    sys.exit("Start the platform first: ./scripts/start-all.sh")
for s in h["services"]:
    check(f"{s['service']} is UP", s["status"] == "UP", s["status"] + " " + json.dumps(s.get("detail") or s.get("error", "")))

print("\n2. Security at the gateway")
check("no token -> 401", call("GET", "/api/quotes")[0] == 401)
ops = login("ravi")
check("ops user may not create quotes -> 403", call("POST", "/api/quotes", ops, {})[0] == 403)

print("\n3. Sales wins a quote  (quote-service publishes quote.won)")
sales = login("neha")
quotes = rows("/api/quotes?status=SENT", sales)
if not check("there is a SENT quote to win", bool(quotes), "reset the data: see Reset everything in the README"):
    sys.exit(1)
quote = quotes[-1]
status, body = call("POST", f"/api/quotes/{quote['number']}/status", sales, {"status": "WON"})
check(f"{quote['number']} ({quote['prospect']}) marked WON", status == 200, json.dumps(body))

print("\n4. engagement-service turns it into a client + engagement  (engagement.created)")
eng = wait_for("engagement", lambda: next((e for e in rows("/api/engagements", sales) if e.get("quoteNumber") == quote["number"]), None))
if not check("engagement created from the quote", eng is not None):
    sys.exit("engagement-service did not create the engagement - check logs/engagement-service.log")
client = eng["clientCode"]
print(f"        {eng['id']} for {client} {eng['clientName']}")
check("provisioning-service added the client", wait_for("client", lambda: any(c["code"] == client for c in ((lambda b: b if isinstance(b, dict) else {})(call("GET", "/api/provisioning/meta", ops)[1])).get("clients", []))) is not None)
check("billing-service opened an account", wait_for("account", lambda: any(a["client_code"] == client for a in rows("/api/billing/accounts", ops))) is not None)

print("\n5. Ops provisions 2 VMs  (RabbitMQ work queue -> provisioning-worker -> resource.provisioned)")
status, job = call("POST", "/api/provisioning/jobs", ops, {"client_code": client, "job_type": "VM", "environment": "qa", "params": {"count": 2, "size": "small", "os": "Ubuntu 24.04"}})
if not check("job accepted (202)", status == 202, json.dumps(job)):
    sys.exit(1)
done = wait_for("job", lambda: (lambda j: j if j and j["status"] in ("SUCCEEDED", "FAILED") else None)(call("GET", f"/api/provisioning/jobs/{job['number']}", ops)[1]), 120)
check(f"{job['number']} SUCCEEDED", bool(done) and done["status"] == "SUCCEEDED", (done or {}).get("error") or (done or {}).get("status", "timed out - is provisioning-worker running?"))
check("resource-service has both VMs in the inventory",
      wait_for("resources", lambda: len(rows(f"/api/resources?client={client}", ops)) >= 2) is not None)
inv = wait_for("invoice", lambda: next((i for i in rows(f"/api/billing/invoices?client={client}&status=DRAFT", ops)), None))
check("billing-service put both VMs on a DRAFT invoice", bool(inv) and float(inv["subtotal"]) >= 9490, json.dumps(inv))

print("\n6. Finance issues the invoice  (invoice.issued)")
finance = login("anita")
if inv:
    status, body = call("POST", f"/api/billing/invoices/{inv['number']}/issue", finance)
    check(f"{inv['number']} issued", status == 200, json.dumps(body))

print("\n7. notification-service sent the emails")
want = {"quote.won", "engagement.created", "resource.provisioned", "invoice.issued"}
seen = wait_for("events", lambda: (lambda t: t if want <= t else None)({n["type"] for n in rows("/api/notifications", ops)}), 30) or set()
check("received quote.won, engagement.created, resource.provisioned, invoice.issued", want <= seen, f"seen: {sorted(seen)}")
status, mail = call("GET", "/api/v1/messages", base=MAIL)
check("Mailpit holds the emails", status == 200 and mail.get("messages_count", mail.get("total", 0)) >= 4, f"open {MAIL} to read them")

print()
if failed:
    print(f"{len(failed)} check(s) FAILED: " + "; ".join(failed))
    sys.exit(1)
print("ALL CHECKS PASSED - the whole event chain works end to end.")
PY
