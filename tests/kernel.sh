#!/bin/sh
# Run from the repository root inside a disposable VM as root.
# Only the child namespace sees the temporary pair. Failure destroys both ends.
set -eu
exec unshare --net -- sh -ec '
  ip link add sl-lan type veth peer name sl-sink
  ip link set sl-sink address 02:00:00:00:00:02
  ip link set sl-sink up
  ip addr add 192.0.2.1/24 dev sl-lan
  ip link set sl-lan up
  for i in 2 3 4 5; do
    ip neigh add 192.0.2.$i lladdr 02:00:00:00:00:02 nud permanent dev sl-lan
  done
  node tests/kernel.cjs
'
