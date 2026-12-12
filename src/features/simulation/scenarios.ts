import type { TroubleshootingScenarioDefinition } from '../../types';

export const TROUBLESHOOTING_SCENARIOS: TroubleshootingScenarioDefinition[] = [
  {
    id: 'pc-cannot-ping-gateway',
    title: 'PC Cannot Ping Default Gateway',
    category: 'connectivity',
    difficulty: 'beginner',
    supported: true,
    templateId: 'small-office',
    faultToInject: 'incorrect-ip',
    suggestedTest: {
      operation: 'ping',
      target: '10.10.10.1',
    },
    symptoms: [
      'Host ICMP Echo requests fail or time out before reaching the local router.',
      'ARP cache on the workstation has no resolved MAC entry for the default gateway.',
    ],
    diagnosticSteps: [
      'Inspect the host IPv4 address and subnet mask in the Device Inspector or via CLI.',
      'Verify whether the host address belongs to the same subnet as the gateway (10.10.10.1/24).',
      'Run ARP or Ping to observe whether the packet is dropped at L3/ARP resolution.',
    ],
    possibleCauses: [
      'Host assigned an IPv4 address outside the local gateway subnet.',
      'Gateway interface is shut down or cable between switch and router is disconnected.',
    ],
    solution:
      'Reconfigure the host interface with a valid IPv4 address in 10.10.10.0/24 or restore the fault.',
    explanation:
      'When a host IP sits in a different IPv4 prefix than its default gateway, it cannot reach the gateway via local Layer 2 ARP and ICMP delivery fails.',
  },
  {
    id: 'vlan-communication-failure',
    title: 'VLAN Communication Failure',
    category: 'switching',
    difficulty: 'intermediate',
    supported: true,
    templateId: 'vlan-network',
    faultToInject: 'vlan-mismatch',
    suggestedTest: {
      operation: 'ping',
      target: '172.16.10.12',
    },
    symptoms: [
      'Two hosts in the same IP subnet cannot ping each other through the Layer 2 switch.',
      'ARP broadcasts from one host never arrive at the destination workstation.',
    ],
    diagnosticSteps: [
      'Check `show vlan brief` on the switch to confirm port-to-VLAN memberships.',
      'Verify both connected switchports share the same access VLAN (VLAN 10) or permitted trunk.',
      'Inspect simulation hops to see where the broadcast ARP request is isolated.',
    ],
    possibleCauses: [
      'Switch access port was assigned to the wrong VLAN ID (e.g., VLAN 99).',
      '802.1Q trunk allowed VLAN list excludes the active VLAN.',
    ],
    solution:
      'Assign both host switchports to the same VLAN (`switchport access vlan 10`) or restore normal configuration.',
    explanation:
      'Layer 2 switches isolate broadcast domains per VLAN ID; frames in VLAN 99 are never flooded to ports in VLAN 10 without an L3 router or SVI.',
  },
  {
    id: 'dhcp-failure',
    title: 'DHCP Address Lease Failure',
    category: 'services',
    difficulty: 'beginner',
    supported: true,
    templateId: 'dhcp-dns-network',
    faultToInject: 'cable-disconnect',
    suggestedTest: {
      operation: 'dhcp',
    },
    symptoms: [
      'Client running `renew dhcp` or DHCP discovery fails to obtain an IPv4 lease.',
      'DHCP DISCOVER broadcast never receives an OFFER from the DHCP server.',
    ],
    diagnosticSteps: [
      'Run DHCP Discovery from the Traffic Generator or `renew dhcp` on Client-01.',
      'Check link status along the switch path toward DHCP-Srv (192.168.50.2).',
      'Verify DHCP service is enabled and pool `192.168.50.0/24` exists on the server.',
    ],
    possibleCauses: [
      'Physical cable between router/server/client and switch is disconnected.',
      'DHCP service disabled or no active address pool matching the client segment.',
    ],
    solution:
      'Reconnect the broken link or enable the DHCP server pool for 192.168.50.0/24.',
    explanation:
      'DHCP relies on Layer 2 broadcast propagation for DISCOVER/REQUEST frames; any broken link or disabled service prevents lease assignment.',
  },
  {
    id: 'dns-resolution-failure',
    title: 'DNS Hostname Resolution Failure',
    category: 'services',
    difficulty: 'intermediate',
    supported: true,
    templateId: 'dhcp-dns-network',
    faultToInject: 'interface-shutdown',
    suggestedTest: {
      operation: 'dns',
      hostname: 'portal.corp.netverse.local',
    },
    symptoms: [
      '`nslookup portal.corp.netverse.local` fails with DNS unreachable or timeout.',
      'Hosts can reach peers by IPv4 address if links exist, or fail reaching DNS-Srv (192.168.50.3).',
    ],
    diagnosticSteps: [
      'Verify the DNS server IP configured on Client-01 (`192.168.50.3`).',
      'Ping 192.168.50.3 to isolate whether the failure is network reachability or DNS service state.',
      'Inspect interface administrative state (`show ip interface brief`) on the DNS path.',
    ],
    possibleCauses: [
      'Gateway or DNS server interface is administratively shut down.',
      'Client DNS server IP is missing or authoritative A record does not exist.',
    ],
    solution:
      'Bring the down interface back up (`no shutdown`) and confirm `portal.corp.netverse.local` exists in DNS records.',
    explanation:
      'DNS name lookups send UDP port 53 queries to the configured resolver IP; an interface shutdown or missing record breaks hostname resolution.',
  },
  {
    id: 'missing-route',
    title: 'Missing Static Route Between Subnets',
    category: 'routing',
    difficulty: 'intermediate',
    supported: true,
    templateId: 'static-routing',
    faultToInject: 'missing-route',
    suggestedTest: {
      operation: 'traceroute',
      target: '192.168.2.10',
    },
    symptoms: [
      'SiteA-Host (192.168.1.10) can ping its local gateway (192.168.1.1) but cannot reach SiteB-Host (192.168.2.10).',
      'Packet Inspector shows `NO_ROUTE` drop at SiteA-RTR.',
    ],
    diagnosticSteps: [
      'Run `traceroute 192.168.2.10` from SiteA-Host to find which router stops forwarding.',
      'Execute `show ip route` on SiteA-RTR and verify if `192.168.2.0/24` is listed.',
      'Confirm the WAN next-hop `10.0.0.2` is reachable across Serial0/0/0.',
    ],
    possibleCauses: [
      'Missing static route entry for the remote subnet on an intermediate router.',
      'Return route missing on the remote router (asymmetric routing drop).',
    ],
    solution:
      'Add the missing static route (`ip route 192.168.2.0 255.255.255.0 10.0.0.2`) on SiteA-RTR or click Restore Fault.',
    explanation:
      'Routers forward packets strictly according to their longest-prefix routing table; without a static or default route to 192.168.2.0/24, SiteA-RTR drops the packet.',
  },
  {
    id: 'interface-down',
    title: 'Router Interface Administratively Down',
    category: 'connectivity',
    difficulty: 'beginner',
    supported: true,
    templateId: 'router-and-switch',
    faultToInject: 'interface-shutdown',
    suggestedTest: {
      operation: 'ping',
      target: '192.168.1.1',
    },
    symptoms: [
      'End devices lose connectivity to other segments and to the router gateway.',
      'Interface operational status shows `down` and admin state shows `down`.',
    ],
    diagnosticSteps: [
      'Inspect interface states on the router via Inspector or CLI (`show ip interface brief`).',
      'Identify interfaces showing `administratively down`.',
      'Issue `no shutdown` in interface configuration mode or toggle Admin Up.',
    ],
    possibleCauses: [
      'Interface manually disabled via `shutdown` command.',
      'Physical link disconnected on the connected port.',
    ],
    solution:
      'Re-enable the interface with `no shutdown` in CLI or restore the injected fault.',
    explanation:
      'When an interface is administratively down, it drops both ingress and egress frames and removes its connected subnet from active routing.',
  },
  {
    id: 'disconnected-cable',
    title: 'Disconnected Physical Link',
    category: 'connectivity',
    difficulty: 'beginner',
    supported: true,
    templateId: 'basic-lan',
    faultToInject: 'cable-disconnect',
    suggestedTest: {
      operation: 'ping',
      target: '192.168.1.11',
    },
    symptoms: [
      'Cable indicator highlights red/broken on the topology canvas.',
      'Connected interfaces drop to operational state `down` and packets cannot traverse.',
    ],
    diagnosticSteps: [
      'Check physical connection statuses on the canvas and in Monitoring -> Interface Statistics.',
      'Locate the disconnected cable segment between endpoints.',
      'Restore the link or reconnect compatible interfaces.',
    ],
    possibleCauses: [
      'Cable was disconnected or damaged.',
      'Wrong cable medium used between incompatible ports.',
    ],
    solution:
      'Set the disconnected link status back to active or reconnect the ports.',
    explanation:
      'Simulation packets are validated strictly against active physical/wireless links; disconnected links immediately terminate packet propagation.',
  },
  {
    id: 'acl-blocking',
    title: 'Firewall / Router ACL Blocking Traffic',
    category: 'security',
    difficulty: 'intermediate',
    supported: true,
    templateId: 'firewall-network',
    faultToInject: 'acl-blocking',
    suggestedTest: {
      operation: 'tcp',
      target: '172.16.100.10',
    },
    symptoms: [
      'Packets route cleanly to the perimeter firewall or router, then drop with `ACL_DENIED`.',
      'TCP/ICMP connections to DMZ-Web (172.16.100.10) fail consistently.',
    ],
    diagnosticSteps: [
      'Run TCP or Ping simulation and inspect the `dropped` step in the Packet Inspector.',
      'Review active ACL rules under Inspector -> Configuration / Security on Perimeter-FW.',
      'Remove or reorder overly broad `deny any` rules blocking valid traffic.',
    ],
    possibleCauses: [
      'An inbound or outbound `deny any` ACL rule matches before any permit statement.',
      'Wrong source/destination filter or port rule on Perimeter-FW.',
    ],
    solution:
      'Delete the `deny any` ACL rule on Perimeter-FW or restore normal configuration.',
    explanation:
      'ACL rules are evaluated sequentially at packet ingress/egress; a matching deny rule drops the packet immediately and increments interface drop counters.',
  },
  {
    id: 'duplicate-ip',
    title: 'Duplicate IPv4 Address Conflict',
    category: 'connectivity',
    difficulty: 'intermediate',
    supported: true,
    templateId: 'small-office',
    faultToInject: 'duplicate-ip',
    suggestedTest: {
      operation: 'arp',
      target: '10.10.10.1',
    },
    symptoms: [
      'Two interfaces on the same LAN answer ARP requests for the same IPv4 address.',
      'Packet Inspector reports `DUPLICATE_IP` collision during ARP resolution.',
    ],
    diagnosticSteps: [
      'Run ARP Probe or Ping toward `10.10.10.1` and inspect the Simulation Timeline.',
      'Compare IPv4 assignments across all interfaces on the 10.10.10.0/24 segment.',
      'Reassign a unique host IP to the conflicting endpoint.',
    ],
    possibleCauses: [
      'Static IP manually assigned to a workstation collides with gateway or another host.',
      'Overlapping DHCP pool and static address allocation.',
    ],
    solution:
      'Assign a unique IPv4 address to the colliding workstation interface or restore the fault.',
    explanation:
      'ARP relies on a 1-to-1 mapping between IPv4 and MAC addresses inside a broadcast domain; duplicate responders cause ambiguity and deterministic conflict drops.',
  },
  {
    id: 'incorrect-subnet-mask',
    title: 'Incorrect Subnet Mask Boundary',
    category: 'addressing',
    difficulty: 'intermediate',
    supported: true,
    templateId: 'basic-lan',
    faultToInject: 'incorrect-subnet-mask',
    suggestedTest: {
      operation: 'ping',
      target: '192.168.1.12',
    },
    symptoms: [
      'A host fails to communicate with neighbors on the same switch even though IP addresses look adjacent.',
      'Because the mask is `/30` instead of `/24`, the host believes peer IPs require a default gateway.',
    ],
    diagnosticSteps: [
      'Compare the source host subnet mask (`255.255.255.252`) against peers (`255.255.255.0`).',
      'Check Routing Decisions in the Packet Inspector to see why the host attempts gateway forwarding.',
      'Correct the subnet mask back to `255.255.255.0`.',
    ],
    possibleCauses: [
      'Too-narrow subnet mask (`/30`) misconfigured on host interface.',
      'Gateway and client disagree on network prefix length.',
    ],
    solution:
      'Update the interface subnet mask to `255.255.255.0` or restore normal configuration.',
    explanation:
      'Hosts determine local vs. remote destinations using bitwise AND of their own IP and subnet mask; a mismatched `/30` mask shrinks the perceived local subnet.',
  },
  {
    id: 'ospf-adjacency-failure',
    title: 'OSPF Neighbor Adjacency Failure',
    category: 'routing',
    difficulty: 'advanced',
    supported: false,
    unsupportedReason: 'Requires OSPF dynamic routing protocol (not implemented in this version — use Static Routes).',
    symptoms: [
      'OSPF routers stuck in EXSTART or INIT state across WAN links.',
      'Dynamic routes missing from routing table despite physical connectivity.',
    ],
    diagnosticSteps: [
      'Verify OSPF hello/dead timers, area IDs, and subnet masks match on both sides.',
      'Check interface MTU values and authentication keys.',
    ],
    possibleCauses: [
      'Mismatched OSPF area ID or Hello/Dead timer intervals.',
      'MTU mismatch between router interfaces.',
    ],
    solution: 'Align OSPF area and timers (available once OSPF engine support is added).',
    explanation:
      'OSPF dynamic routing protocol simulation is deferred in this version; NetVerse Lab currently supports deterministic static and connected routing.',
  },
  {
    id: 'onu-registration-failure',
    title: 'GPON ONU Registration Failure',
    category: 'optical',
    difficulty: 'advanced',
    supported: false,
    unsupportedReason: 'Requires GPON optical protocol simulation (not implemented in this version).',
    symptoms: [
      'Customer ONU fails OMCI ranging and stays unregistered on the OLT PON port.',
      'Subscriber WAN link remains down despite fiber connection.',
    ],
    diagnosticSteps: [
      'Verify ONU serial/LOID authorization profile on the OLT.',
      'Check splitter path continuity and PON wavelength.',
    ],
    possibleCauses: [
      'Unauthorized ONU serial number or wrong OMCI line profile.',
      'Excessive upstream fiber attenuation.',
    ],
    solution: 'Authorize ONU serial on OLT PON port (requires GPON simulation module).',
    explanation:
      'GPON optical framing, OMCI provisioning, and optical power budgets are deferred in this version.',
  },
  {
    id: 'weak-optical-signal',
    title: 'Weak Optical Signal / High dBm Attenuation',
    category: 'optical',
    difficulty: 'advanced',
    supported: false,
    unsupportedReason: 'Requires GPON optical signal attenuation modeling (not implemented in this version).',
    symptoms: [
      'Receive optical power falls below -28 dBm sensitivity threshold.',
      'Intermittent packet errors and link flapping on optical drop.',
    ],
    diagnosticSteps: [
      'Measure Rx optical dBm at ONT/ONU and Tx power at OLT.',
      'Compute total splitter and splice insertion loss across 1:16 or 1:32 cascades.',
    ],
    possibleCauses: [
      'Dirty fiber connector, sharp macro-bend, or excessive passive splitter ratio.',
    ],
    solution: 'Clean connectors, reduce split loss, or shorten span (requires GPON optical engine).',
    explanation:
      'Optical power budget simulation is not included in the current deterministic IP/Ethernet simulation engine.',
  },
];
