# The host catalogue (fixture). Commented-out hosts and the empty vm_hosts map
# are not guests.

lxc_hosts = {
  # An app guest, sized small.
  "life-manager01" = {
    ipv4    = "192.0.2.10/24"
    groups  = ["life_manager"]
    tags    = ["web", "terraform"]
    cores   = 2
    memory  = 1024
    disk_gb = 10
  }

  "pihole01" = {
    ipv4    = "192.0.2.11/24"
    groups  = ["pihole"]
    tags    = ["dns", "terraform"]
    cores   = 1
    memory  = 512
    disk_gb = 4
  }

  /* The deploy runner; a { brace } in a comment must not confuse the parser. */
  "runner01" = {
    ipv4    = "192.0.2.12/24"
    groups  = ["github_runner"]
    tags    = ["ci", "terraform"]
    cores   = 2
    memory  = 2048
    disk_gb = 12
  }
}

# retropie01 is deliberately absent:
#
# vm_hosts = {
#   retropie01 = {
#     ipv4 = "192.0.2.13/24"
#   }
# }
vm_hosts = {}
