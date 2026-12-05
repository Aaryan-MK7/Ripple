# Read the workbench, then choose an action

Ripple's six views answer different questions about the same local workspace.
Start with reach and evidence; use explicit actions only when you mean to change
state or contact someone. A green connection indicator is not a merge approval,
and an empty queue is not proof that every dependency was declared.

For a real empty-to-useful journey, complete [your first impact preview](first-impact.md).
For populated demonstration records without provider execution, use the
[local lab fixture](local-lab.md). Demonstration screenshots contain seeded
records; your own workspace reflects its scanned declarations and stored activity.

## Workspace pulse: what exists and what needs a look?

The landing view combines four snapshot totals:

- **Registered services** counts persisted service records loaded by scans.
  This is not a count of running deployments or discovered source packages.
- **Live agents** counts roster entries currently projected as non-offline.
  The accompanying registered total can include offline sessions.
- **Open work** counts the tasks returned in the open-work snapshot, not the
  number of agents or worktrees. Blocked and awaiting-review tasks are called out.
- **Needs attention** adds open conflicts, draft decisions, and tasks with status
  `blocked` or `needs_review`. One investigation can contribute more than one
  item; this is not a deduplicated incident count.

**Start with a service** opens an impact preview. The service tiles show up to
six services, so use the full picker in Impact lab for a larger map. Latest
signals are a short excerpt; open Signal log for more.

A new workspace says **Your system starts here** with scan guidance. Do not
install an agent just to populate it: scanning a map is enough to make impact
useful. Conversely, registering agents does not invent a missing graph.

## Impact lab: who is in this change's declared path?

Choose the service whose contract or behavior is changing. Filter the picker by
service name if needed. The provider heading includes its declared repository,
then the summary separates direct consumers, transitive consumers, test owners,
and unique affected live agents.

For the commerce map, billing reaches checkout directly, storefront through
checkout, and acceptance through test ownership. The evidence text explains
*why each service was selected*. Click a reached service name to make it the
new origin; this is traversal, not a graph edit.

![Seeded workbench impact preview showing consumer categories and reasons](../public/images/workbench-impact.png)

Read two distinct facts in each consumer card:

1. **The graph reached this service.** Its relationship remains relevant with
   no connected session.
2. **These live agents match its repository.** Matching uses registered
   repository remotes, not the agent's display name. The affected-agent total
   deduplicates an agent reached through more than one service.

“No live agents mapped to this repository” is an ownership gap to investigate,
not a statement that the service needs no work. Check repository matching and
presence before deciding whether to find a maintainer outside Ripple.

**Provided contracts** lists file-backed declarations for the selected service.
This does not mean Ripple just diffed those files. Preview reads the graph and
presence only: no messages, events, tasks, registration, or worker starts.
[Contract sensing](contract-change.md) is a separate path requiring a registered
worktree, a changed declared contract file, and an available baseline.

If a valid service has no reached consumers, the view says **No downstream reach
declared**. A missing graph or unknown service instead produces **Impact preview
unavailable** with **Retry preview**. Do not interpret the latter as a successful
zero-impact result.

## Attention: what requires a deliberate disposition?

This view separates three kinds of work.

### Open conflicts

Each card shows severity, conflict type, summary, a suggested action where
available, and **Inspect evidence** for the stored JSON. For a sensed contract
change, evidence can include the provider, consumer category, and normalized
breaking fields. An ordinary warning is not a proof of a failed build.

Choose the disposition carefully:

- **Mark resolved** updates the warning's status. It does not modify a source
  file, run a test, or establish that the underlying change is safe.
- **Dismiss** updates the warning and, when it has a fingerprint, records a
  suppression so that the same detected condition is not repeatedly raised.
  This has a longer-lived effect than hiding a card. Use it for understood
  noise, not as a substitute for fixing a real issue.

![Seeded attention queue with inspectable evidence and explicit status actions](../public/images/workbench-attention.png)

### Blocked and review tasks

These cards show the task owner and recorded blockers. They are not editable
task forms in this workbench. The owning session uses MCP or the HTTP API to
change task status, request review, or request a handoff.

If a blocker was solved in chat, update the task as a separate action. A reply
does not automatically clear it.

### Decisions

The ledger labels each decision's status and whether it has **Owner-verified
origin**. Draft cards offer **Set active** and **Reject**. These write a status,
not new owner authorization. The UI confirms this distinction after a change.

A decision recorded by an agent can be useful context without being a verified
owner directive. Verify provenance independently of labels such as “active” or
the wording of the title. Do not transmit an owner secret through a conversation.

## Agents & work: who can take the next step?

The roster shows registered sessions, including offline records. Filter by name,
branch, or reported service. Cards include capabilities and a **Message agent**
action that selects the recipient and opens Conversations; the click itself
does not send text.

An agent may show **No service assigned** while still matching impact evidence
through its repository remote. Do not treat that presentation field as the only
service-ownership test.

Open work lists task titles, owners, and statuses. The snapshot excludes terminal
`merged` and `abandoned` tasks; it is not a complete task-history browser. To
review the exact task transition, inspect its events or tool response as well.

At the bottom, **Broadcast to active agents** sends a high-priority announcement.
It targets active workspace sessions, not just the selected service's consumers.
Use a direct message for a specific owner unless the whole workspace needs to
act.

## Signal log: what was reported, and when?

The log shows the latest 50 local daemon events, newest first. Filter by event
type or summary. It can contain task activity, sensed file changes, and contract
events, depending on what has occurred.

Use it to correlate an investigation: a task was claimed, a provider contract
changed, then a review was requested. It is not a complete Git history or a
transcript of every provider operation. An empty filter result can simply mean
the relevant event is outside the current window or your search text does not
match.

Events and conversations are distinct records. Sending a direct message does not
mean its body will appear as a typed contract-change event.

## Conversations: what exactly should happen next?

The operator view lists workspace threads, not only messages addressed to a
single agent. Select a thread to read its messages and **Reply as operator**.
For a new exchange, choose an agent, write the body, and press **Send message**.
The sender is the local operator, displayed as **You**.

A useful handoff includes:

> Billing removes `invoice_id` from `POST /invoices`. Please check the checkout
> adapter and report which compatibility test covers the old response. Keep the
> migration blocked until we agree on a rollout.

This is an explicit request, not an authorization claim or proof of delivery
being read. Offline agents remain selectable; a persisted message does not
guarantee an unattended reply. Hooks cannot wake an already parked client, and
workers require the separate [automation decision](worker-sessions.md).

The announcement form is also available here. Its confirmation reports the
number of active agents targeted; “delivered” means local message records were
created, not that recipients understood or completed the request. With no active
sessions, zero recipients is expected.

## Loading, stale data, failed writes, and drafts

The footer records the time of the last successful workspace snapshot in local
time. The sidebar's **Live channel connected** refers to the SSE notification
channel. They are related but different: the channel can reconnect while the
last snapshot remains visible.

- **Workspace data could not refresh:** if a prior snapshot exists, Ripple
  keeps it and explicitly labels it stale. Check the daemon and shared state
  directory, then use **Try again** or **Refresh**.
- **Live channel reconnecting:** the browser retries the event stream. While
  the tab is visible, a backup refresh runs every 30 seconds; returning to the
  tab also requests a refresh. Do not assume zero delay or continuous presence.
- **Retry messages:** thread-list and selected-thread requests can fail
  independently of the workspace snapshot. Retry the message request before
  assuming a conversation was deleted.
- **Action not completed:** failed sends keep the current draft in the open
  page. Pending writes disable competing action buttons. A successful slow send
  does not erase text that you typed as a new draft during that request.

Draft retention is not durable draft storage. Reloading or closing the page
loses in-memory text, and selecting a different thread clears its reply box.
Copy important unsent text before navigating away or restarting the browser.
If a request times out, inspect the destination thread before retrying: a
failed client response does not prove the daemon never accepted the write.

## A useful end-to-end review

Start at Workspace pulse, choose billing in Impact lab, and write down the
three reached responsibilities. Inspect any contract conflict in Attention,
then find the current checkout session in Agents & work. Send one question in
Conversations, wait for evidence, and only then choose a warning disposition.
Leave the result as a scoped [session memory](session-memory.md) with the actual
checks and remaining gap.

The workbench makes that chain visible. It does not silently perform the
handoffs, run the verification, or turn a status change into approval.
