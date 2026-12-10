lxc_hosts = {
  "life-manager01" = {
    ipv4   = "192.0.2.10/24"
    groups = ["life_manager"]
  }
  "runner01" = {
    ipv4   = "192.0.2.11/24"
    groups = ["github_runner"]
  }
  "check01" = {
    ipv4   = "192.0.2.12/24"
    groups = ["check_runner"]
  }
  "pihole01" = {
    ipv4   = "192.0.2.13/24"
    groups = ["pihole"]
  }
  "rues-arcade01" = {
    ipv4   = "192.0.2.14/24"
    groups = ["rues_arcade"]
  }
  "rues-cooking-hub01" = {
    ipv4   = "192.0.2.15/24"
    groups = ["rues_cooking_hub"]
  }
  "creative-archive01" = {
    ipv4   = "192.0.2.16/24"
    groups = ["creative_archive"]
  }
  "notes-archive01" = {
    ipv4   = "192.0.2.17/24"
    groups = ["notes_archive"]
  }
  "tailscale01" = {
    ipv4   = "192.0.2.18/24"
    groups = ["tailscale"]
  }
}
vm_hosts = {}
