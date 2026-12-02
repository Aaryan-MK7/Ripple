<script lang="ts">
  import { onMount } from "svelte";
  import { createRefreshQueue, request } from "./client";
  import { emptySnapshot, type Snapshot, type ImpactPreview, type ThreadSummary, type ChatMessage } from "./model";

  type View = "pulse" | "impact" | "attention" | "coordination" | "activity" | "messages";
  const views: { id: View; label: string; symbol: string }[] = [
    { id: "pulse", label: "Workspace pulse", symbol: "◉" },
    { id: "impact", label: "Impact lab", symbol: "◎" },
    { id: "attention", label: "Attention", symbol: "◇" },
    { id: "coordination", label: "Agents & work", symbol: "⊞" },
    { id: "activity", label: "Signal log", symbol: "≋" },
    { id: "messages", label: "Conversations", symbol: "↗" },
  ];
  let view = $state<View>("pulse");
  let data = $state<Snapshot>(emptySnapshot());
  let loading = $state(true);
  let connected = $state(false);
  let snapshotError = $state("");
  let actionError = $state("");
  let notice = $state("");
  let updatedAt = $state("");
  let pending = $state("");
  let selectedService = $state("");
  let impact = $state<ImpactPreview | null>(null);
  let impactLoading = $state(false);
  let impactError = $state("");
  let impactRevision = $state(0);
  let filter = $state("");
  let serviceSearch = $state("");
  let threads = $state<ThreadSummary[]>([]);
  let activeThread = $state("");
  let messages = $state<ChatMessage[]>([]);
  let chatLoading = $state(false);
  let chatError = $state("");
  let threadError = $state("");
  let chatRevision = $state(0);
  let compose = $state({ to: "", body: "" });
  let reply = $state("");
  let announcement = $state({ subject: "", body: "" });
  let refresh = (_immediate = false) => {};
  let refreshThreads = (_immediate = false) => {};
  let displayedThread = "";
  let alive = false;
  const lifetime = new AbortController();

  const liveAgents = $derived(data.agents.filter((agent) => agent.status !== "offline"));
  const conflicts = $derived(data.conflicts.filter((conflict) => conflict.status === "open"));
  const drafts = $derived(data.decisions.filter((decision) => decision.status === "draft"));
  const blockedTasks = $derived(data.tasks.filter((task) => task.status === "blocked" || task.status === "needs_review"));
  const attentionCount = $derived(conflicts.length + drafts.length + blockedTasks.length);
  const selectedContracts = $derived(data.contracts.filter((contract) => contract.serviceId === selectedService));
  const filteredAgents = $derived(data.agents.filter((agent) =>
    `${agent.name} ${agent.branch ?? ""} ${agent.serviceId ?? ""}`.toLowerCase().includes(filter.toLowerCase())));
  const filteredServices = $derived(data.services.filter((service) => service.name.toLowerCase().includes(serviceSearch.toLowerCase())));
  const visibleEvents = $derived(data.events.filter((event) =>
    `${event.type} ${event.summary}`.toLowerCase().includes(filter.toLowerCase())));
  const humanize = (value: string) => value.replaceAll("_", " ");
  const agentName = (id: string | null) => id === "operator" ? "You" : data.agents.find((agent) => agent.id === id)?.name ?? id ?? "Unassigned";
  const errorText = (error: unknown) => error instanceof Error ? error.message : "The request could not be completed.";
  const time = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Unknown time" : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };
  const dateLabel = new Date().toLocaleDateString([], { month: "short", day: "2-digit", year: "numeric" });

  function navigate(next: View) {
    view = next;
    filter = "";
  }
  function explore(name: string) {
    selectedService = name;
    navigate("impact");
  }

  onMount(() => {
    alive = true;
    const queue = createRefreshQueue(async (signal) => {
      const snapshot = await request<Snapshot>("/dashboard", { signal });
      if (signal.aborted) return;
      data = snapshot;
      updatedAt = new Date().toISOString();
      snapshotError = "";
      loading = false;
      if (!snapshot.services.some((service) => service.name === selectedService)) {
        selectedService = snapshot.services[0]?.name ?? "";
      }
      impactRevision++;
    }, (error) => {
      snapshotError = errorText(error);
      loading = false;
    });
    refresh = queue.schedule;
    queue.schedule(true);
    const chatQueue = createRefreshQueue(async (signal) => {
      const result = await request<{ threads: ThreadSummary[] }>("/chat/threads", { signal });
      if (!signal.aborted) { threads = result.threads; chatError = ""; chatRevision++; }
    }, (error) => { chatError = errorText(error); });
    refreshThreads = chatQueue.schedule;
    chatQueue.schedule(true);
    const source = new EventSource("/events");
    source.onopen = () => {
      connected = true;
      queue.schedule(true);
      chatQueue.schedule(true);
    };
    source.onerror = () => { connected = false; };
    source.onmessage = () => queue.schedule();
    const chatSignal = () => chatQueue.schedule();
    source.addEventListener("chat", chatSignal);
    // Presence can expire without an SSE event. Reconcile, also when returning to the tab.
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") { queue.schedule(); chatQueue.schedule(); }
    }, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") { queue.schedule(true); chatQueue.schedule(true); }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      lifetime.abort();
      queue.dispose();
      chatQueue.dispose();
      source.removeEventListener("chat", chatSignal);
      source.close();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  });

  $effect(() => {
    const service = selectedService;
    const revision = impactRevision;
    void revision;
    impact = null;
    impactError = "";
    impactLoading = !!service;
    if (!service) return;
    const controller = new AbortController();
    request<ImpactPreview>(`/impact?service=${encodeURIComponent(service)}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) impact = result; })
      .catch((error) => { if (!controller.signal.aborted) impactError = errorText(error); })
      .finally(() => { if (!controller.signal.aborted) impactLoading = false; });
    return () => controller.abort();
  });

  $effect(() => {
    const threadId = activeThread;
    const revision = chatRevision;
    void revision;
    if (!threadId) { messages = []; return; }
    const controller = new AbortController();
    if (displayedThread !== threadId) messages = [];
    chatLoading = true;
    threadError = "";
    request<{ messages: ChatMessage[] }>(`/chat/threads/${encodeURIComponent(threadId)}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) { messages = result.messages; displayedThread = threadId; } })
      .catch((error) => { if (!controller.signal.aborted) threadError = errorText(error); })
      .finally(() => { if (!controller.signal.aborted) chatLoading = false; });
    return () => controller.abort();
  });

  async function act(key: string, work: () => Promise<void>) {
    if (pending) return;
    pending = key;
    actionError = "";
    notice = "";
    try { await work(); }
    catch (error) { if (alive) actionError = errorText(error); }
    finally { if (alive) pending = ""; }
  }
  const write = <T,>(path: string, body: unknown) => request<T>(path, { method: "POST", body, signal: lifetime.signal });
  function conflictAction(id: string, action: "resolve" | "dismiss") {
    void act(id, async () => {
      const result = await write<{ ok: boolean }>(`/conflicts/${encodeURIComponent(id)}/${action}`,
        action === "dismiss" ? { reason: "Dismissed by operator in Ripple" } : {});
      if (!result.ok) throw new Error("This conflict no longer exists. Refresh the workspace.");
      notice = action === "resolve" ? "Conflict resolved." : "Conflict dismissed.";
      refresh(true);
    });
  }
  function decisionAction(id: string, status: string) {
    void act(id, async () => {
      await write(`/decisions/${encodeURIComponent(id)}/status`, { status });
      notice = "Decision status updated. This does not grant owner authorization.";
      refresh(true);
    });
  }
  function sendChat() {
    if (!compose.to || !compose.body.trim()) return;
    const draft = { ...compose };
    const previousThread = activeThread;
    const previousView = view;
    void act("send", async () => {
      const result = await write<{ threadId: string }>("/chat/send", { agent_id: "operator", to: draft.to, body: draft.body });
      if (compose.to === draft.to && compose.body === draft.body) {
        compose = { ...compose, body: "" };
        if (activeThread === previousThread && view === previousView) activeThread = result.threadId;
      }
      refreshThreads(true);
      chatRevision++;
      notice = "Message sent.";
    });
  }
  function sendReply() {
    if (!activeThread || !reply.trim()) return;
    const threadId = activeThread;
    const body = reply;
    void act("reply", async () => {
      await write<{ recipients: string[] }>("/chat/reply", { agent_id: "operator", thread_id: threadId, body });
      if (activeThread === threadId && reply === body) reply = "";
      refreshThreads(true);
      chatRevision++;
      notice = "Reply sent.";
    });
  }
  function broadcast() {
    if (!announcement.body.trim()) return;
    const draft = { ...announcement };
    void act("announce", async () => {
      const result = await write<{ sent: number }>("/announce", { ...draft, priority: "high" });
      if (announcement.subject === draft.subject && announcement.body === draft.body) announcement = { subject: "", body: "" };
      notice = `Announcement delivered to ${result.sent} agent${result.sent === 1 ? "" : "s"}.`;
      refresh(true);
    });
  }
</script>

<svelte:head>
  <title>Ripple — Change-impact workbench</title>
  <meta name="description" content="Trace service dependencies, understand change impact, and coordinate your coding agents locally." />
</svelte:head>

<a class="skip" href="#workspace">Skip to workspace</a>
<div class="shell">
  <aside class="sidebar">
    <a class="brand" href="#workspace" onclick={() => navigate("pulse")} aria-label="Ripple workspace pulse">
      <svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M6 21c6-13 10-13 16 0s10 13 15 0M3 12c6-13 10-13 16 0s10 13 15 0M3 30c6-13 10-13 16 0s10 13 15 0" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
      <span>ripple<span class="brand-dot">.</span></span>
    </a>
    <div class="workspace-label"><span class="mini-dot"></span> LOCAL WORKSPACE <span>01</span></div>
    <nav aria-label="Workspace">
      {#each views as item}
        <button class:active={view === item.id} aria-current={view === item.id ? "page" : undefined} onclick={() => navigate(item.id)}>
          <span class="nav-symbol" aria-hidden="true">{item.symbol}</span>{item.label}
          {#if item.id === "attention" && attentionCount}<span class="nav-count">{attentionCount}</span>{/if}
        </button>
      {/each}
    </nav>
    <div class="sidebar-note"><span class="eyebrow">SMALL CHANGE. WIDE REACH.</span><p>Understand what moves<br/>before you make a move.</p><span class="local-tag">Local-first / graph-backed</span></div>
    <div class="sidebar-footer"><span class="status-dot" class:live={connected}></span><div>{connected ? "Live channel connected" : "Live channel reconnecting"}<small>Development workbench</small></div></div>
  </aside>

  <div class="workspace">
    <header class="topbar"><div><span class="muted">Workspace</span><span class="crumb">/</span><strong>{views.find((item) => item.id === view)?.label}</strong></div><div class="topbar-meta"><span class="date">{dateLabel}</span><span class="operator-avatar" title="Local operator">OP</span></div></header>
    <main id="workspace" tabindex="-1">
      <div class="page-heading"><div><div class="eyebrow">RIPPLE / {view === "pulse" ? "THE BIG PICTURE" : view === "impact" ? "FOLLOW THE DEPENDENCIES" : "COORDINATE WITH CONTEXT"}</div><h1>{view === "pulse" ? "Your workspace, in motion." : view === "impact" ? "Every change has a reach." : view === "attention" ? "Focus where it matters." : view === "coordination" ? "People, agents, moving parts." : view === "activity" ? "The signal behind the work." : "Keep the context flowing."}</h1></div><button class="button subtle" onclick={() => { refresh(true); refreshThreads(true); }} disabled={loading}><span aria-hidden="true">↻</span> Refresh</button></div>
      <div class="sr-only" role="status">{loading ? "Loading workspace" : ""}</div>
      {#if snapshotError}<div class="banner error" role="alert"><div><strong>Workspace data could not refresh.</strong><p>{snapshotError} {updatedAt ? "Showing the last successful snapshot." : "Check that your Ripple daemon is running."}</p></div><button class="button" onclick={() => refresh(true)}>Try again</button></div>{/if}
      {#if !connected && !loading}<div class="connection-note"><span class="status-dot"></span> Live updates are reconnecting. A backup refresh runs every 30 seconds while this tab is visible.</div>{/if}
      {#if actionError}<div class="banner error" role="alert"><strong>Action not completed.</strong> {actionError} Your draft has been kept.</div>{/if}
      {#if notice}<div class="banner success" role="status">{notice}<button class="text-button" onclick={() => notice = ""} aria-label="Dismiss confirmation">×</button></div>{/if}

      {#if view === "pulse"}
        <section class="hero">
          <div class="hero-copy"><span class="eyebrow mint">CLARITY BEFORE COORDINATION</span><h2>See the change.<br/><span>Trace the ripple.</span></h2><p>Follow declared dependencies from one service to the next. Find the agents and test owners in its path.</p><button class="button mint-button" onclick={() => navigate("impact")}>Explore change impact <span aria-hidden="true">↗</span></button><div class="hero-foot"><span class="mini-dot"></span> Read-only previews. No workers launched.</div></div>
          <div class="ripple-art" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit orbit-three"></div><div class="cross cross-x"></div><div class="cross cross-y"></div><span class="orbit-label label-top">DEPENDENCIES</span><span class="orbit-label label-bottom">CONTEXT, NOT GUESSWORK</span><span class="orbit-node node-one"></span><span class="orbit-node node-two"></span><span class="orbit-node node-three"></span><div class="orbit-core"><strong>{loading ? "—" : data.services.length.toString().padStart(2, "0")}</strong><span>SERVICES</span></div></div>
        </section>
        <section class="metrics" aria-label="Workspace totals">
          {#each [{ label: "Registered services", value: data.services.length, note: "Your declared system", symbol: "◎" }, { label: "Live agents", value: liveAgents.length, note: `${data.agents.length} registered in total`, symbol: "↗" }, { label: "Open work", value: data.tasks.length, note: `${blockedTasks.length} blocked or awaiting review`, symbol: "⊞" }, { label: "Needs attention", value: attentionCount, note: "Conflicts, reviews & decisions", symbol: "◇" }] as metric}
            <div class="metric"><div>{metric.label}<span aria-hidden="true">{metric.symbol}</span></div><strong>{loading ? "—" : metric.value.toString().padStart(2, "0")}</strong><small>{metric.note}</small></div>
          {/each}
        </section>
        <div class="overview-grid">
          <section class="panel"><div class="section-heading"><div><span class="eyebrow">01 / MAP YOUR REACH</span><h2>Start with a service</h2></div><button class="text-button" onclick={() => navigate("impact")}>Impact lab ↗</button></div>
            {#if data.services.length}<div class="service-tiles">{#each data.services.slice(0, 6) as service}<button class="service-tile" onclick={() => explore(service.name)}><span class="service-icon" aria-hidden="true">◎</span><strong>{service.name}</strong><span aria-hidden="true">↗</span><small>{data.contracts.filter((contract) => contract.serviceId === service.name).length} file-backed contracts</small></button>{/each}</div>
            {:else}<div class="empty"><span class="empty-symbol" aria-hidden="true">◎</span><h3>{loading ? "Reading your workspace…" : "Your system starts here."}</h3><p>Scan a service graph to explore dependencies and change impact.</p><code>ripple service scan ./services.yaml</code></div>{/if}
          </section>
          <section class="panel attention-preview"><div class="section-heading"><div><span class="eyebrow">02 / CLEAR THE PATH</span><h2>Attention queue <span class="count">{attentionCount}</span></h2></div></div>
            {#each conflicts.slice(0, 3) as conflict}<button class="attention-item" onclick={() => navigate("attention")}><span class="severity" class:urgent={conflict.severity === "blocking" || conflict.severity === "high"}>{conflict.severity}</span><strong>{conflict.summary}</strong><small>{humanize(conflict.type)} ↗</small></button>{/each}
            {#if !conflicts.length}<div class="empty compact"><span class="clear-mark" aria-hidden="true">✓</span><h3>{attentionCount ? `${attentionCount} work item${attentionCount === 1 ? "" : "s"} to review` : "A little breathing room."}</h3><p>{attentionCount ? "Review blocked tasks and draft decisions." : "No open conflicts, blocked work, or draft decisions in this snapshot."}</p></div>{/if}
            <button class="queue-link" onclick={() => navigate("attention")}>Open attention queue <span aria-hidden="true">→</span></button>
          </section>
        </div>
        <section class="panel"><div class="section-heading"><div><span class="eyebrow">03 / LATEST SIGNALS</span><h2>Workspace activity</h2></div><button class="text-button" onclick={() => navigate("activity")}>View signal log ↗</button></div>{@render eventList(data.events.slice(0, 4))}</section>
      {:else if view === "impact"}
        <div class="impact-layout">
          <aside class="panel service-picker"><div class="section-heading"><div><span class="eyebrow">ORIGIN POINT</span><h2>Services <span class="count">{data.services.length}</span></h2></div></div><label class="search"><span class="sr-only">Filter services</span><input type="search" bind:value={serviceSearch} placeholder="Find a service…" /></label><div class="service-list">{#each filteredServices as service}<button class:selected={selectedService === service.name} aria-pressed={selectedService === service.name} onclick={() => selectedService = service.name}><span aria-hidden="true">◎</span><span>{service.name}</span><span aria-hidden="true">→</span></button>{/each}{#if !filteredServices.length}<p class="muted padded">{data.services.length ? "No matching services." : "No service graph scanned yet."}</p>{/if}</div><p class="picker-note">Based on your scanned <code>services.yaml</code>. Undeclared dependencies are not inferred.</p></aside>
          <div class="impact-detail" aria-busy={impactLoading}>
            {#if impactError}<div class="banner error" role="alert"><div><strong>Impact preview unavailable</strong><p>{impactError}</p></div><button class="button" onclick={() => impactRevision++}>Retry preview</button></div>
            {:else if impactLoading}<section class="panel empty"><span class="empty-symbol" aria-hidden="true">◎</span><h2>Tracing dependencies…</h2><p>Reading the service graph and current agent presence.</p></section>
            {:else if impact}<section class="impact-origin"><div><span class="eyebrow">CHANGE ORIGIN / READ-ONLY PREVIEW</span><h2>{impact.provider.name}</h2><p class="mono">{impact.provider.repo ?? "No repository declared"}</p></div><span class="read-only">◎ Read-only</span></section>
              <section class="impact-metrics" aria-label="Impact summary">{#each [{ value: impact.summary.direct, label: "Direct consumers" }, { value: impact.summary.indirect, label: "Transitive consumers" }, { value: impact.summary.testOwners, label: "Test owners" }, { value: impact.summary.affectedAgents, label: "Affected live agents" }] as item}<div><strong>{item.value.toString().padStart(2, "0")}</strong><span>{item.label}</span></div>{/each}</section>
              <section class="panel"><div class="section-heading"><div><span class="eyebrow">FOLLOW THE RIPPLE</span><h2>Dependency evidence</h2></div><span class="subtle-label">{impact.consumers.length} reached</span></div>
                {#each impact.consumers as consumer}<article class="consumer"><div class="dependency-track" aria-hidden="true"><span></span></div><div class="consumer-content"><div class="consumer-heading"><button class="text-button service-name" onclick={() => selectedService = consumer.service}>{consumer.service} <span aria-hidden="true">↗</span></button><span class="kind" class:indirect={consumer.kind === "indirect"}>{humanize(consumer.kind)}</span></div><p>{consumer.reason}</p><div class="mono muted">{consumer.repo ?? "No repository declared"}</div><div class="affected-agents">{#each consumer.agents as agent}<span class="agent-chip"><span class="status-dot live"></span>{agent.name}<span class="muted">/ {humanize(agent.status)}</span></span>{/each}{#if !consumer.agents.length}<small class="muted">No live agents mapped to this repository.</small>{/if}</div></div></article>{/each}
                {#if !impact.consumers.length}<div class="empty"><span class="clear-mark" aria-hidden="true">◎</span><h3>No downstream reach declared.</h3><p>This service has no consumers or integration-test owners in the scanned graph. That is not a guarantee of isolation.</p></div>{/if}
              </section>
              <section class="panel"><div class="section-heading"><div><span class="eyebrow">CONTRACT SURFACE</span><h2>Provided contracts</h2></div></div>{#each selectedContracts as contract}<div class="contract-row"><span class="kind">{contract.type}</span><strong>{contract.name}</strong><code>{contract.path}</code></div>{/each}{#if !selectedContracts.length}<p class="muted padded">No file-backed contracts registered for this service.</p>{/if}</section>
              <p class="footnote">Preview only. No messages sent, events emitted, or workers started. Agent counts are unique across affected repositories.</p>
            {:else}<section class="panel empty large"><span class="empty-symbol" aria-hidden="true">◎</span><h2>Pick the first drop.</h2><p>Choose a service to trace its downstream consumers and integration-test owners.</p><code>ripple service scan ./services.yaml</code></section>{/if}
          </div>
        </div>
      {:else if view === "attention"}
        <section class="panel"><div class="section-heading"><div><span class="eyebrow">COLLISIONS & COORDINATION</span><h2>Open conflicts <span class="count">{conflicts.length}</span></h2></div></div>
          {#each conflicts as conflict}<article class="work-card"><div class="card-meta"><span class="severity" class:urgent={conflict.severity === "blocking" || conflict.severity === "high"}>{conflict.severity}</span><span class="mono muted">{humanize(conflict.type)}</span></div><h3>{conflict.summary}</h3>{#if conflict.suggestedAction}<p>{conflict.suggestedAction}</p>{/if}{#if conflict.evidence}<details><summary>Inspect evidence</summary><pre>{JSON.stringify(conflict.evidence, null, 2)}</pre></details>{/if}<div class="actions"><button class="button primary" disabled={!!pending} onclick={() => conflictAction(conflict.id, "resolve")}>{pending === conflict.id ? "Saving…" : "Mark resolved"}</button><button class="button" disabled={!!pending} onclick={() => conflictAction(conflict.id, "dismiss")}>Dismiss</button></div></article>{/each}
          {#if !conflicts.length}<div class="empty compact"><span class="clear-mark" aria-hidden="true">✓</span><h3>No open conflicts.</h3><p>New conflicts will appear here when reported.</p></div>{/if}
        </section>
        <section class="panel"><div class="section-heading"><div><span class="eyebrow">WORK THAT NEEDS A HAND</span><h2>Blocked & review tasks <span class="count">{blockedTasks.length}</span></h2></div></div>{#each blockedTasks as task}<article class="work-card"><span class="kind">{humanize(task.status)}</span><h3>{task.title}</h3><p>{agentName(task.ownerAgentId)}</p>{#if task.blockers?.length}<ul>{#each task.blockers as blocker}<li>{blocker}</li>{/each}</ul>{/if}</article>{/each}{#if !blockedTasks.length}<p class="muted padded">No blocked tasks or review requests in open work.</p>{/if}</section>
        <section class="panel"><div class="section-heading"><div><span class="eyebrow">DECISION LEDGER</span><h2>Decisions</h2></div><span class="subtle-label">Latest {data.decisions.length}</span></div><p class="footnote padded">Changing a status here does not verify owner authorization. Owner-verified decisions keep their separate provenance.</p>{#each data.decisions as decision}<article class="work-card"><div class="card-meta"><span class="kind">{decision.status}</span><span class="subtle-label">{decision.ownerVerified ? "Owner-verified origin" : "Not owner-verified"}</span></div><h3>{decision.title}</h3>{#if decision.description}<p>{decision.description}</p>{/if}{#if decision.status === "draft"}<div class="actions"><button class="button primary" disabled={!!pending} onclick={() => decisionAction(decision.id, "active")}>Set active</button><button class="button" disabled={!!pending} onclick={() => decisionAction(decision.id, "rejected")}>Reject</button></div>{/if}</article>{/each}{#if !data.decisions.length}<p class="muted padded">No decisions recorded yet.</p>{/if}</section>
      {:else if view === "coordination"}
        <section class="panel"><div class="section-heading"><div><span class="eyebrow">WHO IS WORKING WHERE</span><h2>Agent roster <span class="count">{data.agents.length}</span></h2></div><label class="search"><span class="sr-only">Filter agents</span><input type="search" bind:value={filter} placeholder="Name, branch, service…" /></label></div><div class="roster">{#each filteredAgents as agent}<article class="agent-card"><div class="agent-card-top"><span class="avatar">{agent.name.slice(0, 2).toUpperCase()}</span><span class="kind" class:offline={agent.status === "offline"}>{humanize(agent.status)}</span></div><h3>{agent.displayName ?? agent.name}</h3><p class="mono">{agent.branch ?? "No branch reported"}</p><p class="muted">{agent.serviceId ?? "No service assigned"}</p><div class="capabilities">{#each agent.capabilities as capability}<span>{capability}</span>{/each}</div><button class="text-button" onclick={() => { compose.to = agent.id; navigate("messages"); }}>Message agent ↗</button></article>{/each}</div>{#if !filteredAgents.length}<div class="empty"><h3>{data.agents.length ? "No agents match." : "Room for your team."}</h3><p>Registered coding agents appear here with their live presence and capabilities.</p></div>{/if}</section>
        <section class="panel"><div class="section-heading"><div><span class="eyebrow">IN FLIGHT</span><h2>Open work <span class="count">{data.tasks.length}</span></h2></div></div>{#each data.tasks as task}<article class="task-row"><span class="task-marker" aria-hidden="true">⊞</span><div><h3>{task.title}</h3><p class="muted">{agentName(task.ownerAgentId)}</p></div><span class="kind">{humanize(task.status)}</span></article>{/each}{#if !data.tasks.length}<p class="muted padded">No open tasks. Claimed work and handoffs will appear here.</p>{/if}</section>
      {:else if view === "activity"}
        <section class="panel"><div class="section-heading"><div><span class="eyebrow">RECENT COORDINATION EVENTS</span><h2>Signal log</h2></div><label class="search"><span class="sr-only">Filter activity</span><input type="search" bind:value={filter} placeholder="Filter event or summary…" /></label></div><p class="footnote padded">Latest 50 events from the local daemon, newest first.</p>{@render eventList(visibleEvents)}</section>
      {:else if view === "messages"}
        <section class="panel"><div class="section-heading"><div><span class="eyebrow">OPERATOR / ALL WORKSPACE THREADS</span><h2>Conversations</h2></div></div>
          {#if chatError || threadError}<div class="banner error" role="alert">{chatError || threadError}<button class="button" onclick={() => { refreshThreads(true); chatRevision++; }}>Retry messages</button></div>{/if}
          <div class="chat-layout"><aside class="thread-list" aria-label="Conversation threads">{#each threads as thread}<button class:chosen={activeThread === thread.threadId} aria-pressed={activeThread === thread.threadId} onclick={() => { activeThread = thread.threadId; reply = ""; }}><strong>{thread.participants.map(agentName).join(" ↔ ")}</strong><span>{thread.lastMessage.body}</span><small>{thread.messageCount} messages · {time(thread.lastMessage.createdAt)}</small></button>{/each}{#if !threads.length}<p class="muted padded">No conversations yet. Start one below.</p>{/if}</aside><div class="conversation" aria-busy={chatLoading}>{#if activeThread}<div class="messages">{#each messages as message}<article class="message" class:mine={message.senderAgentId === "operator"}><div><strong>{agentName(message.senderAgentId)}</strong><time datetime={message.createdAt}>{time(message.createdAt)}</time></div>{#if message.subject}<h3>{message.subject}</h3>{/if}<p>{message.body}</p></article>{/each}{#if chatLoading}<p class="muted">Loading conversation…</p>{:else if !messages.length}<p class="muted">No messages loaded.</p>{/if}</div><form class="reply-form" onsubmit={(event) => { event.preventDefault(); sendReply(); }}><label for="reply">Reply as operator</label><textarea id="reply" bind:value={reply} rows="2" placeholder="Keep the context together…" required></textarea><button class="button primary" disabled={!!pending || !reply.trim() || chatLoading || !!threadError}>Send reply ↗</button></form>{:else}<div class="empty large"><span class="empty-symbol" aria-hidden="true">↗</span><h3>A shared line of context.</h3><p>Select a conversation or send a direct message to an agent.</p></div>{/if}</div></div>
          <form class="compose-form" onsubmit={(event) => { event.preventDefault(); sendChat(); }}><h3>Start a direct message</h3><div class="compose-grid"><label>Recipient<select aria-label="Recipient" bind:value={compose.to} required><option value="" disabled>Choose an agent</option>{#each data.agents as agent}<option value={agent.id}>{agent.name}{agent.status === "offline" ? " (offline)" : ""}</option>{/each}</select></label><label>Message<textarea bind:value={compose.body} rows="2" placeholder="What do they need to know?" required></textarea></label><button class="button primary" disabled={!!pending || !compose.to || !compose.body.trim()}>{pending === "send" ? "Sending…" : "Send message ↗"}</button></div></form>
        </section>
      {/if}

      {#if view === "coordination" || view === "messages"}
        <section class="broadcast"><div><span class="eyebrow">ONE MESSAGE. SHARED CONTEXT.</span><h2>Broadcast to active agents</h2><p>Send a high-priority announcement across your workspace.</p></div><form onsubmit={(event) => { event.preventDefault(); broadcast(); }}><label>Subject <span class="muted">(optional)</span><input bind:value={announcement.subject} placeholder="A brief heading" /></label><label>Announcement<textarea bind:value={announcement.body} rows="2" placeholder="What should everyone know?" required></textarea></label><button class="button primary" disabled={!!pending || !announcement.body.trim()}>{pending === "announce" ? "Broadcasting…" : "Broadcast announcement ↗"}</button></form></section>
      {/if}
      <footer class="page-footer"><span>RIPPLE <span aria-hidden="true">/</span> A clearer path through change.</span><span>{updatedAt ? `Snapshot ${time(updatedAt)}` : "Awaiting first snapshot"} · Local time</span></footer>
    </main>
  </div>
</div>

{#snippet eventList(events: Snapshot["events"])}
  <ol class="event-list">{#each events as event}<li><span class="event-dot" class:important={event.severity === "high" || event.severity === "blocking"}></span><div><div class="event-meta"><span>{humanize(event.type)}</span><span class="severity" class:urgent={event.severity === "high" || event.severity === "blocking"}>{event.severity}</span></div><p>{event.summary}</p></div><time datetime={event.createdAt}>{time(event.createdAt)}</time></li>{/each}</ol>{#if !events.length}<div class="empty compact"><h3>No signals to show.</h3><p>Coordination events will appear as your agents work.</p></div>{/if}
{/snippet}
