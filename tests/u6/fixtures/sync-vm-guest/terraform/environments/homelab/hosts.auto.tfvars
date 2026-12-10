lxc_hosts = {
  "life-manager01" = {
    ipv4   = "192.0.2.10/24"
    groups = ["life_manager"]
  }
}

# retropie01 is commented out and not a guest.
vm_hosts = {
  # retropie01 = {
  #   ipv4 = "192.0.2.13/24"
  # }
  "arcade02" = {
    ipv4   = "192.0.2.14/24"
    groups = ["arcade"]
  }
}
