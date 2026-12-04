# Follow a change through the map

Impact lab answers a bounded question: **which services and test owners are
reachable from this declared provider, and which live agents match their repos?**
It explains the map you supplied, not every dependency your code might contain.

## Build the map once

A scan parses service names, repository remotes, provided contracts, consumes
edges, and integration-test ownership. Reverse dependency and normalized-remote
indexes support repeated queries without rescanning every edge for every service.
Contract IDs include the service, type, and complete path to avoid collisions.
Scans are transactional and currently additive; removing YAML does not remove a
previously persisted contract or service automatically.

## Traverse from one exact origin

`GET /api/v1/impact?service=<encoded-name>` selects an exact service key. Encode
spaces and punctuation rather than trimming a valid name. A missing/blank input
returns 400. An unknown service or unavailable graph returns 404.

Traversal uses a cursor-based breadth-first queue and visited set. A cycle cannot
loop forever or turn the provider into its own consumer. Direct and transitive
consumers retain a reason, and test owners are added for the provider and reached
services. A disconnected service can legitimately have no downstream declarations.

## Match ownership without inventing it

Repository remotes are normalized and matched against registered repositories.
Current live sessions are grouped by those remotes. A consumer result contains
its service, repository, classification, reason, and matching agents. Summary
counts distinguish direct consumers, transitive consumers, test owners, and unique
affected agents. Multiple affected services in one repository do not inflate the
unique-agent total.

## Keep the read boundary hard

The preview does not call event routing, create deliveries, update agent presence,
write conflicts, or start workers. Tests check those negative guarantees as well
as graph results. The browser can refresh evidence when the snapshot changes
without turning inspection into a side effect.

An operator can separately send a message or review Attention. Those are write
paths with their own failure and authorization boundaries. Read
[the evidence model](/architecture/evidence-model) and
[local trust](/architecture/local-trust) before treating a preview as a decision.
