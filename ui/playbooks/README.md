# Playbook format

Each per-app JSON playbook declares match rules using `aliases`, `urls`, and `processes`; the `parameters` to resolve; ordered `steps` with an observable `end_state`; shared `verifiers`; known `interruptions`; and a truthful `report` rule. The build generates `manifest.json` from the JSON files in this folder, and the registry loads them at app startup. To add an app, add its JSON file; the router itself does not need app-specific code.

The registry provides guidance to the shared agent loop. Every action still goes through the existing permission checks, confirmation rules, Stop/Esc handling, and shared observation verifier. Unapproved drafts are written locally under the application's `playbooks/drafts` data folder and are never loaded here.
