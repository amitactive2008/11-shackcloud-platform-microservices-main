# Project 11 · ShackCloud Platform (microservices: Node.js · Java · Python · .NET + RabbitMQ)

> **DevOps Shack · Build Tools Module.** Training material by [DevOps Shack](https://devopsshack.com), © 2026, created by Aditya Jaiswal. Keep the branding intact (see [`LICENSE`](LICENSE)).

## What this application is

**ShackCloud Platform** is the internal platform of our company, ShackCloud Services. It takes a deal from "quote won" all the way to "invoice sent" without anyone copying data between systems:

1. Neha (sales) marks quote `QT-2026-2001` for Kaveri Foods as **Won**.
2. A moment later Kaveri Foods is client **CL-007** with engagement **ENG-2026-107**, has a 32 vCPU provisioning quota and a billing account, and a welcome email has been sent. Nobody typed any of that.
3. Ravi (ops) submits a job: "2 small VMs in QA for CL-007". A worker builds them step by step.
4. Each VM appears in the inventory **and** as a line on Kaveri Foods' draft invoice, and the client gets a "your VM is ready" email.
5. Anita (finance) issues the invoice, and the client gets it by email.

It is built as **9 separate programs in 4 languages**, each with its **own build tool** and, where it stores data, its **own database**. To run it you use **npm, Maven, pip and dotnet** in one place, which is why it is the final project of the Build Tools module.

---

## The pieces: microservices, not tiers

Projects 05–10 were **one application split into tiers** (web → API → cache/queue → database).

This project is split a different way: **by business job**. Quotes, engagements, provisioning, billing and so on are each a **small application of its own**, with its own code, build, port and database. These small applications are called **microservices**. Inside, each one has the shape you already know: an API, its business logic and its own database.

```
  Browser ──▶ web-ui :3011 ──▶ api-gateway :9000   (the only door: checks the login, sends each call to the right service)
                                     │
     ┌──────────────┬───────────────┼────────────────┬────────────────┬────────────────┬──────────────────┐
     ▼              ▼               ▼                ▼                ▼                ▼                  ▼
 auth-service  quote-service  engagement-service provisioning-   billing-service  resource-service notification-service
 Node :9001    Node :9002     Java :9003         service         Python :9005     .NET :9006       Python :9007
     │              │               │            Python :9004          │                │                  │
     ▼              ▼               ▼                │                 ▼                ▼                  ▼
   Redis       PostgreSQL        MySQL           PostgreSQL        PostgreSQL        MongoDB         Mailpit (email)
              "quotes"       "engagements"     "provisioning"      "billing"       "resources"
                                                     │
                                                     ▼
                                       RabbitMQ queue ──▶ provisioning-worker (Python, no port)

  ════════════ RabbitMQ: every service sends and receives EVENTS here ("quote.won", "resource.provisioned", ...) ════════════
```

| Service | Language | Build tool | Port | Its database |
|---|---|---|---|---|
| `api-gateway` | Node.js (Express) | npm | 9000 | none |
| `auth-service` | Node.js (Express) | npm | 9001 | Redis |
| `quote-service` | Node.js (Express) | npm | 9002 | PostgreSQL `quotes` |
| `engagement-service` | Java 17 (Spring Boot) | Maven | 9003 | MySQL `engagements` |
| `provisioning-service` | Python (FastAPI) | pip | 9004 | PostgreSQL `provisioning` |
| `provisioning-worker` | Python | pip | none | PostgreSQL `provisioning` (shared with provisioning-service) |
| `billing-service` | Python (FastAPI) | pip | 9005 | PostgreSQL `billing` |
| `resource-service` | C# (.NET 8) | dotnet | 9006 | MongoDB `resources` |
| `notification-service` | Python (FastAPI) | pip | 9007 | none (sends emails through Mailpit) |
| `web-ui` | React + Vite | npm | 3011 | none |

### What each piece contains

- **web-ui:** the React screens (one page per service, plus a **Platform** page showing the health of every service). It sends every `/api/...` call to the gateway.
- **api-gateway:** the **only door** into the platform. For every call it:
  - checks the **login token** (a JWT) and returns **401** if there isn't a valid one;
  - checks the **role**: everyone logged in can read, but only sales can change quotes, only ops can submit jobs, only finance can issue invoices. Otherwise it returns **403**;
  - forwards the call to the service that owns it: `/api/quotes/...` goes to quote-service, `/api/billing/...` to billing-service, and so on (the list is in `services/api-gateway/src/routes.js`).
- **Each service** (quotes, engagements, provisioning, billing, resources, notifications) has the same three parts as a 3-tier backend:
  - **API:** the URLs it answers, each returning JSON. For example, quote-service answers:
    - `GET /quotes` (all quotes);
    - `POST /quotes/QT-2026-2001/status` with `{"status":"WON"}` (win a quote).

    The browser reaches them through the gateway as `/api/quotes/...`. An **API call** is one request to one of these URLs.
  - **Business logic:** the rules of that business area: pricing and GST in quote-service, the vCPU quota in provisioning, invoice amounts in billing.
  - **Its own database:** only that service logs in to it. No service reads another service's tables.
- **auth-service:** checks usernames and passwords, gives out the login token and keeps sessions in Redis.
- **provisioning-worker:** like the worker in Project 10, a program with no port that takes provisioning jobs off a queue and runs them.
- **notification-service:** sends an email for each important event, through **Mailpit**, a fake mail server with a web inbox. Nothing leaves your machine.

### How the services talk: API calls and events

There are two ways:

1. **API calls (synchronous):** when you click something, the browser waits for the answer. Browser → gateway → one service → that service's database → back.
2. **Events (asynchronous):** everything that should happen **because of** that click travels as a message through **RabbitMQ**, a message broker. The service that did the work publishes an event, and every service that cares receives it in its own queue, a moment later.

So when Neha wins a quote, quote-service only saves the change and publishes `quote.won`. It doesn't call the other services:

| Event | Sent by | Received by | What the receiver does |
|---|---|---|---|
| `quote.won` | quote-service | engagement-service | creates the client (CL-xxx) and the engagement (ENG-2026-xxx) |
| `engagement.created` | engagement-service | provisioning-service, billing-service | gives the client a 32 vCPU quota / opens a billing account |
| `resource.provisioned` | provisioning-worker | resource-service, billing-service | adds the VM to the inventory / adds its monthly charge to the draft invoice |
| `provisioning.failed` | provisioning-worker | notification-service | emails the ops team |
| `invoice.issued` | billing-service | notification-service | emails the invoice to the client |
| every event | | notification-service | sends the matching email and shows the event on the Notifications page |

**Why this matters:** if billing-service is down when a quote is won, nothing fails. The events wait in billing's queue in RabbitMQ, and billing processes them when it starts again.

Provisioning jobs use a separate **work queue** in RabbitMQ (`provisioning.jobs`): provisioning-service puts the job number on it, and the worker takes it off, as in Project 10.

---

## The files you need to know

You don't need to read the code. For each language you need to know the **dependency file** (what the build tool downloads), the **config** (where the database and RabbitMQ addresses are) and **how to start it**.

| Language | Dependency file | Build command | What the build produces | Config | Start command |
|---|---|---|---|---|---|
| **Node.js** (gateway, auth, quote) | `package.json` + `package-lock.json` | `npm ci` | nothing to compile: `node_modules/` + `src/` is the app | environment variables read in `src/*.js`, with local defaults | `node src/server.js` |
| **Java** (engagement) | `pom.xml` | `mvn clean package` | **one JAR**: `target/engagement-service.jar` | `src/main/resources/application.properties` | `java -jar target/engagement-service.jar` |
| **Python** (provisioning, worker, billing, notification) | `requirements.txt` | `python3 -m venv .venv` + `pip install -r requirements.txt` | nothing to compile: `.venv/` + `app/` is the app | `app/config.py` (the worker: `worker/config.py`) | `.venv/bin/uvicorn app.main:app --port <port>` (the worker: `.venv/bin/python -m worker`) |
| **C# .NET** (resource) | `ResourceService.csproj` | `dotnet publish -c Release -o out` | a folder of DLLs: `out/ResourceService.dll` | `appsettings.json` | `dotnet out/ResourceService.dll` |
| **React** (web-ui) | `package.json` + `package-lock.json` | `npm ci` + `npm run build` | `dist/` (HTML, CSS, JS files) | `vite.config.js` | `npm run dev` (port 3011) |

A few lines worth knowing:

- **Java · `application.properties`:**

  ```properties
  server.port=${SERVER_PORT:9003}
  spring.datasource.url=jdbc:mysql://${DB_HOST:localhost}:${DB_PORT:3306}/${DB_NAME:engagements}?...
  spring.datasource.username=${DB_USER:engagement}
  spring.rabbitmq.host=${RABBITMQ_HOST:localhost}
  ```

  `${DB_HOST:localhost}` means "use the environment variable `DB_HOST` if it is set, otherwise `localhost`".

- **.NET · `appsettings.json`:**

  ```json
  "Mongo": { "ConnectionString": "mongodb://resource:resource123@localhost:27017/?authSource=admin", "Database": "resources" },
  "RabbitMQ": { "Url": "amqp://shack:shack123@localhost:5672" }
  ```

  `authSource=admin` tells MongoDB that the user `resource` was created in the `admin` database.

- **Python · `app/config.py`** (billing-service as an example):

  ```python
  PORT = int(os.getenv("PORT", "9005"))
  DB_HOST = os.getenv("DB_HOST", "localhost")
  ```

- **Node.js:** quote-service reads `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` in `src/db.js` and `RABBITMQ_URL` in `src/events.js`.
- **web-ui · `vite.config.js`:** `server: { port: 3011, proxy: { '/api': GATEWAY_URL } }`. Vite serves the UI on 3011 and passes every `/api` call to the gateway on port 9000.

Every service also has a **`.env.example`** that lists all the variables it reads. Every default matches a local install, so **nothing needs configuring** to run it on one VM.

**The set-up files for the infrastructure (`infra/`)**, used once in Step 3:

| File | What it creates |
|---|---|
| `postgres-init.sql` | 3 databases on one PostgreSQL server (`quotes`, `provisioning`, `billing`), each with its own user |
| `mysql-init.sql` | the `engagements` database and its user `engagement` |
| `mongo-init.js` | the MongoDB user `resource` for the `resources` database |
| `rabbitmq-definitions.json` | the RabbitMQ user `shack`, the event exchange and all 12 queues, so no event is lost before a service first starts |
| `mailpit.service` | a systemd service that runs Mailpit |

**The helper scripts (`scripts/`):** `build-all.sh`, `start-all.sh`, `stop-all.sh`, `status.sh`, `test-all.sh` and `smoke-test.sh`. Each one is explained in the step where you use it.

---

## Run it, step by step

Use an **Ubuntu 24.04 or 26.04** VM with at least **4 vCPU and 8 GB RAM**. Run every command from the project folder unless the step says otherwise.

### Step 1 · Install the build tools (one time only)

```bash
sudo apt-get update
sudo apt-get install -y git curl ca-certificates gnupg python3 python3-venv python3-pip

curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

sudo apt-get install -y openjdk-17-jdk maven

sudo apt-get install -y libicu-dev
curl -sSL https://dot.net/v1/dotnet-install.sh -o dotnet-install.sh
chmod +x dotnet-install.sh
./dotnet-install.sh --channel 8.0
echo 'export DOTNET_ROOT=$HOME/.dotnet' >> ~/.bashrc
echo 'export PATH=$PATH:$HOME/.dotnet' >> ~/.bashrc
source ~/.bashrc
```

| Command | What it installs |
|---|---|
| `python3 python3-venv python3-pip` | Python, `venv` (a private folder of libraries per service) and **pip** |
| `setup_20.x` + `nodejs` | **Node.js 20 + npm** |
| `openjdk-17-jdk maven` | **Java 17** (the JDK: compiler + runtime) and **Maven** |
| `dotnet-install.sh --channel 8.0` | the **.NET 8 SDK**, from Microsoft's script, into `~/.dotnet`. We use the script because Ubuntu 26.04's own package list only has .NET 10. `libicu-dev` is a library .NET needs |
| the two `echo ... >> ~/.bashrc` lines + `source` | add `~/.dotnet` to your `PATH`, so the `dotnet` command works in every terminal |

Check. Each command should print a version, not "command not found":

```bash
node -v; npm -v; java -version; mvn -v; python3 --version; dotnet --version
```

### Step 2 · Get the code

```bash
git clone https://github.com/DevOps-Shack-BuildTools-CC-Projects/shackcloud-platform-microservices.git
cd shackcloud-platform-microservices
```

If you got the project as a ZIP from the course, extract it and `cd` into the folder instead.

### Step 3 · Install and prepare the infrastructure (one time only)

**3a. Install the servers.** Each one runs as a **systemd service**: it runs in the background and starts again after a reboot.

```bash
sudo apt-get install -y postgresql mysql-server redis-server rabbitmq-server
sudo systemctl enable --now postgresql mysql redis-server rabbitmq-server
```

PostgreSQL, MySQL, Redis and RabbitMQ come from Ubuntu's own package list. MongoDB doesn't, so we add MongoDB's own package list first:

```bash
curl -fsSL https://pgp.mongodb.com/server-9.asc | sudo gpg --dearmor -o /usr/share/keyrings/mongodb-server-9.gpg
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-9.gpg ] https://repo.mongodb.org/apt/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME)/mongodb-org/9.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-9.0.list
sudo apt-get update
sudo apt-get install -y mongodb-org
sudo systemctl enable --now mongod
```

- The first line downloads MongoDB's signing key, so `apt` can check that the packages really come from MongoDB.
- The second line adds MongoDB's package list. `$(. /etc/os-release && echo $VERSION_CODENAME)` fills in your Ubuntu's code name automatically.
- After `apt-get update`, `apt` can install `mongodb-org`. Its service is called **`mongod`**.

Mailpit is a single program; its install script puts it in `/usr/local/bin`, and our unit file runs it as a service:

```bash
sudo bash < <(curl -sL https://raw.githubusercontent.com/axllent/mailpit/develop/install.sh)
sudo cp infra/mailpit.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now mailpit
```

`daemon-reload` tells systemd to read the new unit file.

**3b. Create the databases, users and queues:**

```bash
sudo -u postgres psql < infra/postgres-init.sql
sudo mysql < infra/mysql-init.sql
mongosh --quiet --file infra/mongo-init.js
sudo rabbitmq-plugins enable rabbitmq_management
sudo cp infra/rabbitmq-definitions.json /tmp/
sudo chmod 644 /tmp/rabbitmq-definitions.json
sudo rabbitmqctl import_definitions /tmp/rabbitmq-definitions.json
```

| Command | What it does |
|---|---|
| `sudo -u postgres psql < infra/postgres-init.sql` | runs the SQL file as the PostgreSQL admin (the `postgres` Linux user, no password needed) |
| `sudo mysql < infra/mysql-init.sql` | runs the SQL file as the MySQL admin (`root` logs in through Linux `sudo`, no password needed) |
| `mongosh --quiet --file infra/mongo-init.js` | runs the JavaScript file in the MongoDB shell |
| `rabbitmq-plugins enable rabbitmq_management` | turns on RabbitMQ's web console on port 15672 |
| `cp ... /tmp/` + `chmod 644` | copies the RabbitMQ file to `/tmp` and lets every user read it. `rabbitmqctl` runs as the `rabbitmq` Linux user, which cannot read files inside your home folder |
| `rabbitmqctl import_definitions /tmp/rabbitmq-definitions.json` | loads the user `shack`, the exchanges and the 12 queues. Give it the full path: a relative path like `infra/...` is not found, and `< file` can make the command hang |

Redis needs no set-up: auth-service creates its own keys.

**3c. Check it:**

```bash
systemctl is-active postgresql mysql mongod redis-server rabbitmq-server mailpit
```

You should see `active` six times. Then open:

- `http://<vm-ip>:15672` (login `shack` / `shack123`) → **Queues**: you should see 12 queues, 6 plus their 6 `.dlq` (dead-letter) queues.
- `http://<vm-ip>:8025`: the empty Mailpit inbox.

### Step 4 · Build every service with its own build tool

Build them one by one the first time, so you see what each tool does. Later, `./scripts/build-all.sh` builds everything with one command.

**Node.js (npm):**

```bash
cd services/auth-service  && npm ci && cd ../..
cd services/quote-service && npm ci && cd ../..
cd services/api-gateway   && npm ci && cd ../..
```

`npm ci` reads `package-lock.json` and downloads the exact library versions into `node_modules/`. Node.js has nothing to compile.

**Java (Maven):**

```bash
cd services/engagement-service
mvn clean package -DskipTests
ls -lh target/engagement-service.jar
cd ../..
```

- `clean` deletes the old `target/` folder.
- `package` downloads the dependencies from `pom.xml` into `~/.m2`, compiles the code and builds the JAR.
- `-DskipTests` skips the tests here; you run them in their own step.
- The result is one **fat JAR** with every library inside, so it runs on any machine with Java 17.

**Python (venv + pip), the same commands for each of the 4 Python services:**

```bash
for s in provisioning-service provisioning-worker billing-service notification-service; do
  (cd services/$s && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt)
done
```

- The loop runs the commands once per service.
- `python3 -m venv .venv` creates the service's private library folder.
- `.venv/bin/pip install` installs into it. `requirements-dev.txt` is `requirements.txt` plus pytest, for the tests. On a production server you would install only `requirements.txt`.

**.NET (dotnet):**

```bash
cd services/resource-service
dotnet publish ResourceService.csproj -c Release -o out
ls out/ResourceService.dll
cd ../..
```

`dotnet publish` downloads the NuGet packages listed in the `.csproj` (`MongoDB.Driver`, `RabbitMQ.Client`), compiles in `Release` mode and puts everything needed to run into `out/`.

**Web UI (npm + Vite):**

```bash
cd web-ui && npm ci && npm run build && cd ..
```

`npm run build` creates `dist/`, the web UI's artifact.

### Step 5 · Start the services

**Option A: one terminal per service.** This is best for learning, because you see every log. Open 10 terminals (or 10 MobaXterm tabs). Each command below works from a brand-new terminal: it goes into the service's folder by its full path and starts it in the same line. Paste one command per terminal, **in this order**:

**Terminal 1 · auth-service (Node.js, port 9001)**

```bash
cd ~/shackcloud-platform-microservices/services/auth-service && node src/server.js
```

**Terminal 2 · quote-service (Node.js, port 9002)**

```bash
cd ~/shackcloud-platform-microservices/services/quote-service && node src/server.js
```

**Terminal 3 · engagement-service (Java, port 9003)**

```bash
cd ~/shackcloud-platform-microservices/services/engagement-service && java -jar target/engagement-service.jar
```

**Terminal 4 · provisioning-service (Python, port 9004)**

```bash
cd ~/shackcloud-platform-microservices/services/provisioning-service && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 9004
```

**Terminal 5 · provisioning-worker (Python, no port). Start it after terminal 4: provisioning-service creates the tables**

```bash
cd ~/shackcloud-platform-microservices/services/provisioning-worker && .venv/bin/python -m worker
```

**Terminal 6 · billing-service (Python, port 9005)**

```bash
cd ~/shackcloud-platform-microservices/services/billing-service && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 9005
```

**Terminal 7 · resource-service (.NET, port 9006)**

```bash
cd ~/shackcloud-platform-microservices/services/resource-service && dotnet out/ResourceService.dll
```

**Terminal 8 · notification-service (Python, port 9007)**

```bash
cd ~/shackcloud-platform-microservices/services/notification-service && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 9007
```

**Terminal 9 · api-gateway (Node.js, port 9000)**

```bash
cd ~/shackcloud-platform-microservices/services/api-gateway && node src/server.js
```

**Terminal 10 · web-ui (React, port 3011)**

```bash
cd ~/shackcloud-platform-microservices/web-ui && npm run dev
```

- `~` is your home folder (`/home/ubuntu`). These paths assume you cloned the project there, as in Step 2. If it is somewhere else, change `~/shackcloud-platform-microservices` in each command.
- Each service runs in the front of its terminal, so its log stays visible there. Press **Ctrl + C** in a terminal to stop that service.
- Terminal 7 needs `dotnet` on your `PATH`. A new terminal reads `~/.bashrc`, where Step 1 added it, so nothing extra is needed.
- `.venv/bin/uvicorn` and `.venv/bin/python` run the programs from the service's own `.venv`, so you don't need `source .venv/bin/activate`.
- Each service prints the DevOps Shack banner and then a line saying it is listening.
- Lines like `RabbitMQ not reachable - retrying in 3 s` or `Waiting for PostgreSQL` are normal for a few seconds while everything starts.

**Option B: everything in the background with one command:**

```bash
./scripts/start-all.sh      # starts all 10, logs go to logs/<service>.log
./scripts/stop-all.sh       # stops them gracefully
```

### Step 6 · Check that everything is healthy

```bash
./scripts/status.sh
```

```
platform: UP   (7/7 services UP)

SERVICE                STATUS        MS  DETAIL
auth-service           UP             6  redis=UP
quote-service          UP             8  db=UP events=UP
engagement-service     UP            12  db=UP events=UP
provisioning-service   UP            13  db=UP events=UP workers=1 waiting=0
billing-service        UP             4  db=UP events=UP
resource-service       UP             9  db=UP events=UP
notification-service   UP             4  events=UP smtp=localhost:1025
```

The script calls the gateway's `/api/health`, which asks every service for its health. `db` is the service's database, `events` is RabbitMQ.

You can also call the gateway yourself. First log in and keep the token, then send it with each call:

```bash
TOKEN=$(curl -s localhost:9000/api/auth/login -H 'Content-Type: application/json' \
        -d '{"username":"admin","password":"shack123"}' | python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')
curl -s localhost:9000/api/engagements -H "Authorization: Bearer $TOKEN" | head -c 400
curl -si localhost:9000/api/quotes -H "Authorization: Bearer $TOKEN" | grep -i "x-served-by\|x-request-id"
```

- The first command logs in and stores the token in the shell variable `TOKEN`.
- `Authorization: Bearer $TOKEN` is how every call proves who you are. Without it the gateway answers 401.
- `X-Served-By` shows which service answered.
- `X-Request-Id` is a unique ID the gateway gives every call. Every service logs it, so you can follow one click through the logs of several services.

### Step 7 · Use it in the browser

Open **`http://<vm-ip>:3011`** (open ports 3011, 8025 and 15672 in the security group if you browse from your laptop). All passwords are `shack123`:

| Login | Who | May change |
|---|---|---|
| `neha` | sales | quotes, engagements |
| `ravi` | operations | provisioning jobs, resources |
| `anita` | finance | invoices |
| `admin` | administrator | everything |

Keep **Mailpit** (`:8025`) open in a second window, and the RabbitMQ console (`:15672` → Queues) in a third.

1. **As `neha`** → **Quotes**: QT-2026-2001 (Kaveri Foods) is SENT. Click **Won**.
2. **Engagements**: ENG-2026-107 for **CL-007 Kaveri Foods** has appeared. Mailpit has "Deal won" and "Welcome to ShackCloud".
3. **As `ravi`** → **Provisioning**: CL-007 has a 32 vCPU quota. Submit: CL-007, Virtual machines, qa, count 2, small. Watch the progress, and the **Worker** column showing which worker took the job.
4. **Resources**: two `vm-c007-qa-…` entries (from MongoDB, through the .NET service). Mailpit: two "Ready: VM …" emails.
5. **As `anita`** → **Billing**: Kaveri Foods has a DRAFT invoice with two lines of Rs 4,745 plus 18% GST. Open it and click **Issue invoice**. Mailpit gets the invoice email.
6. **Notifications** shows every event in order, with the email each one produced.

### Step 8 · Run the end-to-end smoke test

```bash
./scripts/smoke-test.sh
```

It plays the whole story through the gateway: login and 401/403 security, win a quote, client and engagement created, provision 2 VMs, inventory and invoice lines, issue the invoice, events and emails received. It prints PASS or FAIL for each check and ends with `ALL CHECKS PASSED`. In a real pipeline, a test like this runs after every deployment.

> It wins one SENT quote per run, and the sample data has two. After two runs, reset the data (see "Useful commands").

---

## What happens when something is down

Watch `./scripts/status.sh` and the UI while you try these.

| Try this | What you see | Why |
|---|---|---|
| `sudo systemctl stop rabbitmq-server` | Every service is **DEGRADED** (database fine, events down) but still serves reads. Winning a quote or submitting a job returns **503** and saves nothing | No change is saved that the rest of the company can't hear about. Start RabbitMQ and within seconds everything is UP again, with no restart |
| Stop billing-service, win a quote and provision a VM, then start billing-service | The account and invoice lines appear once billing starts | The events waited in billing's queue (you can see the count in the RabbitMQ console). Nothing was lost |
| `sudo systemctl stop mysql` | Only engagement-service is **DOWN** | Each service has its own database, so a failure stays in one place |
| Start a second worker (`cd services/provisioning-worker && WORKER_NAME=worker-2 .venv/bin/python -m worker`) and submit 4 jobs | `workers=2`, and the jobs are shared | Add workers to go faster, as in Project 10 |
| Submit a job and `kill -9` the worker running it | The other worker finishes the job | The worker confirms a job to RabbitMQ only when it is done. An unconfirmed job is given to another worker |
| Stop the api-gateway | The UI can't reach anything, but events still flow between services | The gateway is only the door for API calls |

---

## Run the unit tests

Each service has unit tests for its business rules, with no database, RabbitMQ or network. Run them all and get a summary table:

```bash
./scripts/test-all.sh
```

Or run one service's tests inside its folder. Each language has its own test command:

| Language | Command | Test tool |
|---|---|---|
| Node.js (auth, quote, gateway) | `npm test` | Node's built-in test runner |
| Java (engagement) | `mvn test` | JUnit 5 |
| Python (provisioning, worker, billing, notification) | `.venv/bin/pytest` | pytest |
| .NET (resource) | `dotnet test tests/ResourceService.Tests` | xUnit |

All 61 tests should pass. A CI pipeline for this project has one build-and-test job per service, each with its own tool. That is what a polyglot (many-language) company's pipeline looks like.

---

## Useful commands

| Task | Command |
|---|---|
| health of every service | `./scripts/status.sh` |
| a service's log (Option B) | `tail -f logs/quote-service.log` |
| PostgreSQL (as admin) | `sudo -u postgres psql`, then `\l` lists the databases, `\c quotes` switches to one, `\dt` lists its tables, `\q` exits |
| MySQL (as admin) | `sudo mysql -e "SELECT code, name FROM engagements.clients;"` |
| MongoDB | `mongosh resources --eval 'db.resources.find({}, {name:1, clientCode:1, _id:0}).toArray()'` |
| RabbitMQ queues and message counts | `sudo rabbitmqctl list_queues name messages consumers` |
| a server's status and log | `sudo systemctl status <name> --no-pager` and `sudo journalctl -u <name> -n 30` |

**Reset all the data:**

```bash
./scripts/stop-all.sh
sudo -u postgres psql -c "DROP DATABASE quotes;" -c "DROP DATABASE provisioning;" -c "DROP DATABASE billing;"
sudo -u postgres psql -c "CREATE DATABASE quotes OWNER quote;" -c "CREATE DATABASE provisioning OWNER provisioning;" -c "CREATE DATABASE billing OWNER billing;"
sudo mysql -e "DROP DATABASE engagements; CREATE DATABASE engagements;"
mongosh --quiet resources --eval 'db.dropDatabase()'
for q in $(sudo rabbitmqctl list_queues -q --no-table-headers name); do sudo rabbitmqctl purge_queue -q "$q"; done
./scripts/start-all.sh
```

- The services re-create their tables and sample data when they start.
- The last loop empties every RabbitMQ queue: `list_queues -q --no-table-headers name` prints just the queue names, and `purge_queue` empties each one.

### Ports and logins

| What | Where | Login |
|---|---|---|
| Web UI | `http://<vm-ip>:3011` | neha / ravi / anita / admin, password `shack123` |
| API gateway | `http://<vm-ip>:9000/api` | token from `/api/auth/login` |
| RabbitMQ console | `http://<vm-ip>:15672` | shack / shack123 |
| Mailpit inbox | `http://<vm-ip>:8025` | none |
| Swagger (Python APIs) | `:9004/provisioning/docs`, `:9005/billing/docs` | none |
| PostgreSQL :5432 | `localhost` | quote/quote123, provisioning/provisioning123, billing/billing123 |
| MySQL :3306 | `localhost` | engagement / engagement123 |
| MongoDB :27017 | `localhost` | resource / resource123 |
| Redis :6379 | `localhost` | none |

---

## What to remember as a DevOps engineer

- **Microservices are split by business job, not by tier.** Each service has its own code, build, port and database, so each can be built, deployed, scaled and fixed on its own.
- **One database per service.** No service reads another's tables, so you can back up, upgrade or move one database without touching the others.
- **One door (the gateway).** Only port 9000 (and the UI) faces users. The services can stay on a private network.
- **API calls for what the user waits for, events for everything that follows.** A down service doesn't break the others; its events wait in RabbitMQ.
- **Four languages, four build tools, four kinds of artifact:** `node_modules/` + source (npm), a JAR (Maven), a `.venv` + source (pip), a folder of DLLs (dotnet). Your CI/CD pipeline has to build every one of them.
- **Health has three levels:** `UP`, `DEGRADED` (works, but something it uses is down) and `DOWN`. Load balancers and Kubernetes probes use these.
- **Follow one click with `X-Request-Id`** through the logs of every service it touched.

---

## Common errors

| Error | Cause and fix |
|---|---|
| A server in Step 3c isn't `active` | See why with `sudo systemctl status <name> --no-pager` and `sudo journalctl -u <name> -n 30`, then `sudo systemctl start <name>` |
| `import_definitions` says `File infra/rabbitmq-definitions.json does not exist`, or stays on `Importing definitions in JSON from standard input ...` | `rabbitmqctl` runs as the `rabbitmq` user and cannot read your home folder. Press Ctrl + C and use the three lines of Step 3b: copy the file to `/tmp`, then import it with the full path `/tmp/rabbitmq-definitions.json` |
| `mongod` stops right after it starts (Ubuntu 26.04) | MongoDB 9.0 needs a recent kernel: `sudo apt update && sudo apt full-upgrade -y && sudo reboot`, then `sudo systemctl start mongod`. The reason is in `/var/log/mongodb/mongod.log` |
| `password authentication failed`, `Access denied` or `Authentication failed` in a service's log | That service's database user wasn't created. Run its line of Step 3b again |
| A service is DEGRADED with `events=DOWN` | RabbitMQ is down or the `shack` user is missing. Check `systemctl is-active rabbitmq-server` and `sudo rabbitmqctl list_users`; if `shack` is missing, repeat the last three lines of Step 3b (`cp`, `chmod`, `import_definitions`). The service reconnects by itself |
| `EADDRINUSE` / "address already in use" | That service is already running (maybe from `start-all.sh`). Run `./scripts/stop-all.sh`, or find it with `sudo ss -ltnp \| grep 900` |
| provisioning-worker prints `waiting for PostgreSQL … and the jobs table` | Start provisioning-service first: it creates the tables |
| Jobs stay QUEUED | No worker is running (`workers=0` in status). Start provisioning-worker |
| engagement-service fails with `Communications link failure` | MySQL isn't running: `sudo systemctl start mysql`, then start the service again |
| `mvn` fails with `Could not resolve dependencies` | The VM can't reach Maven Central: check with `curl -I https://repo.maven.apache.org/maven2/` |
| `dotnet: command not found` | Run the .NET part of Step 1, then `source ~/.bashrc` |
| Login works but every page says 401 | `JWT_SECRET` is different in auth-service and api-gateway. Use the same value in both, or leave it unset in both |
| No emails in Mailpit | Check notification-service's log for `[email] could not send`, and `systemctl is-active mailpit` |

---

## DevOps Shack branding & license

This application is **DevOps Shack training material** (© 2026 DevOps Shack, created by Aditya Jaiswal). You may build it, run it, change it and show it in your portfolio as a project you implemented during DevOps Shack training. You may **not** remove the branding, claim it as your own work, or republish it. See [`LICENSE`](LICENSE).

The branding is checked in several places, and the platform stops working if it is removed:

- **In the browser:** a DevOps Shack strip and badge on every page; if they are hidden or deleted, the page is replaced with a "branding removed" screen.
- **At build time:** the web UI's `npm run build` fails if its brand files are changed.
- **At start-up:** every service checks the brand text before it starts; if it was changed, the service refuses to start (exit code 78).
- **On every response:** `X-Built-By: DevOps Shack (devopsshack.com)` headers, and each service answers `GET /<name>/brand`.
