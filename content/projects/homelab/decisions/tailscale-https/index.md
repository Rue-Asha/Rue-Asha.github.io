---
title: Tailscale HTTPS instead of my own Let's Encrypt setup
summary: The apps get HTTPS as Tailscale Services on the subnet router, which gets and renews their certificates, after a Let's Encrypt setup on every app guest was tried and reverted.
status: accepted
date: 2026-12-09
verified: 2026-12-09
related:
  - /projects/homelab/security/
  - /projects/homelab/architecture/
  - /writing/tailscale-subnet-router/
---

## Context

Until December 2026 the five apps answered plain HTTP on their LAN addresses.
I use them from my phone and laptop over Tailscale, and none of them is
reachable from the internet, so a certificate needs a DNS challenge, a domain
and a DNS provider with an API. My first attempt,
[#83](https://github.com/Rue-Asha/Homelab-Managment/pull/83), merged on
2026-12-07. I reverted it
([#84](https://github.com/Rue-Asha/Homelab-Managment/pull/84), merged the next
day) because I had merged it before the DNS account and its token existed; the
deploy stopped at the token check before it changed anything on a host.

## Options considered

- **Let's Encrypt on each app's nginx, with DNS challenges at deSEC.** The
  reverted attempt: certbot and a renewal timer on five guests. It lost for
  good when deSEC's dedyn.io registration turned out to be closed.
- **Tailscale on every app guest,** serving HTTPS itself or handing a
  certificate to nginx: five more tailnet nodes, and every app guest changes.
- **Tailscale Services on the subnet router I already had.** Certificates
  live on one guest, and the apps keep plain HTTP behind it.

## Decision

[#85](https://github.com/Rue-Asha/Homelab-Managment/pull/85) made the subnet
router publish each app as a Tailscale Service with its own HTTPS name.
tailscaled gets and renews the certificates and passes each request to the
app's nginx. The services are code, applied by the deploy workflow, which then
checks that each one exists and that its app answers through it. The same
night [#86](https://github.com/Rue-Asha/Homelab-Managment/pull/86) let nginx
on every app guest answer only the router and loopback, so the apps are now
reachable only through the tailnet
([runbook](https://github.com/Rue-Asha/Homelab-Managment/blob/main/docs/tailscale-https.md)).

## Consequences

- No certificate code, renewal timer or DNS account in the repository.
- The router is a single point: when it's down, so are the apps, and the way
  in is SSH to a guest.
- A device without Tailscale can't use the apps at all, and the service names
  appear in public certificate transparency logs. I accepted both.
- The service definitions, their approval and the access grants are set by
  hand in the Tailscale admin console. Nothing alerts me if a renewal fails;
  the runbook has a manual expiry check.
