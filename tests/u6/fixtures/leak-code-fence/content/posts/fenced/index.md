---
title: Fenced config
summary: Two code blocks that spell out a guest id.
date: 2026-03-12
---

A YAML block.

```yaml
vmid: 104
name: example
```

An HCL block.

```hcl
resource "proxmox_lxc" "app" {
  vmid = 104
}
```
