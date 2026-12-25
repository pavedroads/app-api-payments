# How to run payments

## On your laptop

| Command | What it does |
|---|---|
| `npm ci` | Fetches the packages, exactly as they stand in `package-lock.json` |
| `npm test` | Checks the types and runs every test. It takes half a minute and needs nothing else |
| `npm run build` | Puts everything the image needs into `build/` |
| `pave app run` | Starts both components with a database and a topic of their own, made-up secrets, and a played ledger and card processor |
| `pave app check` | The same checks as on a pull request, and a plan of what would change |

## In our environments

A merge into `main` runs in development by itself, and then in staging. For production somebody asks, and an approver says yes: `pave release promote payments`.

| What you want to know | Where |
|---|---|
| Does it run, and which version? | `pave app status payments` |
| What does it print? | `pave app logs payments` |
| Everything on one page | `pave app open payments` |

## How it starts and stops

The platform starts the image with the name of a component from `app.yaml`. The program makes the tables that are missing, answers `/health`, and prints `ready`. When it has to stop, it takes nothing new, finishes what it began, and ends.

Settings and secrets stand in `app.yaml`. The program reads them with `setting('NAME')`.
