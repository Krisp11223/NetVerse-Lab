import type { AcademyDifficulty, Course, Lesson, QuizQuestion } from '../../types';

interface LessonBlueprint {
  id: string;
  title: string;
  summary: string;
  durationMinutes: number;
  contentType: Lesson['contentType'];
  objectives: string[];
  heading1: string;
  body1: string;
  takeaways1: string[];
  diagramType?: NonNullable<Lesson['sections']>[number]['diagramType'];
  diagramTitle?: string;
  diagramCaption?: string;
  heading2: string;
  body2: string;
  codeExample: string;
  exercisePrompt: string;
  exerciseOptions: string[];
  exerciseAnswer: string;
  exerciseHint: string;
  exerciseExplanation: string;
  quiz: QuizQuestion[];
}

function buildCourse(params: {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: AcademyDifficulty;
  category: string;
  estimatedHours: number;
  prerequisites?: string[];
  lessons: LessonBlueprint[];
}): Course {
  return {
    id: params.id,
    slug: params.slug,
    title: params.title,
    description: params.description,
    difficulty: params.difficulty,
    category: params.category,
    estimatedHours: params.estimatedHours,
    prerequisites: params.prerequisites,
    labs: [],
    lessons: params.lessons.map((l, idx) => ({
      id: l.id,
      courseId: params.id,
      title: l.title,
      summary: l.summary,
      order: idx + 1,
      durationMinutes: l.durationMinutes,
      contentType: l.contentType,
      objectives: l.objectives,
      passingScorePercent: 70,
      sections: [
        {
          id: `${l.id}-s1`,
          heading: l.heading1,
          body: l.body1,
          keyTakeaways: l.takeaways1,
          diagramType: l.diagramType,
          diagramTitle: l.diagramTitle,
          diagramCaption: l.diagramCaption,
        },
        {
          id: `${l.id}-s2`,
          heading: l.heading2,
          body: l.body2,
          codeExample: l.codeExample,
          exercise: {
            id: `${l.id}-ex`,
            prompt: l.exercisePrompt,
            checkType: 'choice',
            options: l.exerciseOptions,
            answerKey: l.exerciseAnswer,
            hint: l.exerciseHint,
            explanation: l.exerciseExplanation,
          },
        },
      ],
      quiz: l.quiz,
    })),
  };
}

export const ACADEMY_COURSES: Course[] = [
  // 1. Networking Fundamentals
  buildCourse({
    id: 'course-networking-fundamentals',
    slug: 'networking-fundamentals',
    title: 'Networking Fundamentals',
    description:
      'Master packet encapsulation, the OSI and TCP/IP models, IPv4 binary math, subnet boundaries, and end-to-end host communication.',
    difficulty: 'foundations',
    category: 'Core Foundations',
    estimatedHours: 4,
    lessons: [
      {
        id: 'nf-1-osi',
        title: 'OSI & TCP/IP Encapsulation Models',
        summary: 'Understand how application data is encapsulated into segments, packets, frames, and physical signals.',
        durationMinutes: 20,
        contentType: 'interactive-diagram',
        objectives: [
          'Map the 7 OSI layers to real protocols and PDUs',
          'Distinguish Layer 2 MAC forwarding from Layer 3 IP routing',
        ],
        heading1: 'Protocol Layering & Data Encapsulation',
        body1:
          'Modern packet networks decompose complexity into independent protocol layers. As user data moves down the stack, each layer prepends a header (and at Layer 2, a trailing FCS checksum). Routers inspect Layer 3 IP headers to pick the next hop, while switches inspect Layer 2 Ethernet headers without modifying IP source/destination addresses.',
        takeaways1: [
          'L4 Segment/Datagram carries TCP/UDP port numbers for multiplexing services.',
          'L3 Packet carries logical IPv4/IPv6 addresses preserved end-to-end (unless translated by NAT).',
          'L2 Frame carries hop-by-hop MAC addresses rewritten at every router hop.',
        ],
        diagramType: 'osi-stack',
        diagramTitle: 'OSI 7-Layer Encapsulation Architecture',
        diagramCaption: 'Each protocol layer wraps the upper PDU with control headers required for delivery.',
        heading2: 'Inspecting Encapsulation Across a Hop',
        body2:
          'When PC-1 (192.168.1.10) pings Server-1 (10.0.1.50) across Router R1, the IP header stays 192.168.1.10 -> 10.0.1.50, while the Ethernet Destination MAC changes from R1-LAN MAC on the first link to Server-1 MAC on the final link.',
        codeExample: `Hop 1 (PC-1 -> R1):   L2 [Src: PC1_MAC | Dst: R1_Gi0/0_MAC] | L3 [192.168.1.10 -> 10.0.1.50] | ICMP Echo
Hop 2 (R1 -> Srv-1):  L2 [Src: R1_Gi0/1_MAC | Dst: Srv1_MAC]   | L3 [192.168.1.10 -> 10.0.1.50] | ICMP Echo`,
        exercisePrompt: 'Which header fields change at every Layer 3 router boundary during normal IPv4 forwarding?',
        exerciseOptions: [
          'Source IP and Destination IP',
          'Source MAC, Destination MAC, and IP TTL',
          'TCP Destination Port only',
          'Ethernet EtherType field',
        ],
        exerciseAnswer: 'Source MAC, Destination MAC, and IP TTL',
        exerciseHint: 'Switches forward frames transparently, whereas routers strip and rebuild the L2 frame and decrement TTL.',
        exerciseExplanation:
          'A router strips the incoming L2 frame, decrements IP TTL by 1, resolves the egress next-hop MAC via ARP, and encapsulates the packet in a new L2 frame.',
        quiz: [
          {
            id: 'nf-1-q1',
            prompt: 'Which PDU corresponds to Layer 3 (Network Layer)?',
            options: ['Frame', 'Packet', 'Segment', 'Symbol'],
            correctIndex: 1,
            explanation: 'Layer 3 exchanges IP packets; Layer 2 handles frames and Layer 4 handles TCP segments / UDP datagrams.',
          },
          {
            id: 'nf-1-q2',
            prompt: 'What prevents an IPv4 packet from looping forever if a routing loop occurs?',
            options: ['FCS CRC32', '802.1Q Tag', 'TTL (Time To Live)', 'ARP Cache Timeout'],
            correctIndex: 2,
            explanation: 'Each router decrements TTL by 1; when TTL reaches 0, the packet is dropped and ICMP Time Exceeded is generated.',
          },
        ],
      },
      {
        id: 'nf-2-ipv4',
        title: 'IPv4 Addressing, CIDR & Subnetting',
        summary: 'Calculate network IDs, broadcast addresses, usable host ranges, and CIDR masks accurately.',
        durationMinutes: 25,
        contentType: 'reading',
        objectives: [
          'Compute network address and broadcast address using bitwise AND',
          'Determine usable host count (2^host_bits - 2) for any CIDR prefix',
        ],
        heading1: 'Network Prefix vs. Host Identifier',
        body1:
          'An IPv4 address is a 32-bit unsigned integer split into network bits (masked with 1s) and host bits (masked with 0s). Bitwise AND between an IP and its subnet mask yields the exact network prefix. Setting all host bits to 1 produces the directed broadcast address.',
        takeaways1: [
          '/24 (255.255.255.0) reserves 8 host bits: 2^8 - 2 = 254 usable host IPs.',
          '/30 point-to-point links provide exactly 2 usable host IPs for router-to-router links.',
          'Hosts on different subnets must communicate via a default gateway.',
        ],
        heading2: 'Worked Subnetting Example: 192.168.10.64/26',
        body2:
          'A /26 prefix leaves 32 - 26 = 6 host bits, giving a block size of 64 addresses (62 usable hosts). Subnet mask is 255.255.255.192.',
        codeExample: `IP Address:  192.168.10.75   (01001011 in last octet)
Subnet Mask: 255.255.255.192 (/26 -> 11000000)
Network ID:  192.168.10.64   (.64 to .127 block)
First Host:  192.168.10.65
Last Host:   192.168.10.126
Broadcast:   192.168.10.127`,
        exercisePrompt: 'How many usable host IPv4 addresses exist in a /28 subnet (255.255.255.240)?',
        exerciseOptions: ['12 hosts', '14 hosts', '16 hosts', '30 hosts'],
        exerciseAnswer: '14 hosts',
        exerciseHint: 'Count host bits = 32 - 28 = 4, then subtract network and broadcast addresses.',
        exerciseExplanation: 'With 4 host bits, total addresses = 2^4 = 16; subtracting network ID and broadcast leaves 14 usable hosts.',
        quiz: [
          {
            id: 'nf-2-q1',
            prompt: 'Which subnet mask matches CIDR prefix /27?',
            options: ['255.255.255.192', '255.255.255.224', '255.255.255.240', '255.255.255.248'],
            correctIndex: 1,
            explanation: '/27 uses 3 host-borrowed bits in the 4th octet: 128 + 64 + 32 = 224.',
          },
        ],
      },
      {
        id: 'nf-3-arp-icmp',
        title: 'ARP Resolution & ICMP Diagnostics',
        summary: 'Trace how ARP maps IPv4 to MAC addresses and how ICMP verifies end-to-end reachability.',
        durationMinutes: 20,
        contentType: 'cli-drill',
        objectives: [
          'Explain why ARP broadcasts stay confined to a single Layer 2 broadcast domain',
          'Interpret ping and traceroute outcomes deterministically',
        ],
        heading1: 'Address Resolution Protocol (ARP)',
        body1:
          'Before a host can build an Ethernet frame, it needs the destination MAC address. If the target IP is in the local subnet, the host broadcasts an ARP Request for the target IP; if remote, it sends an ARP Request for its default gateway IP.',
        takeaways1: [
          'ARP Request uses destination MAC FF:FF:FF:FF:FF:FF; ARP Reply is unicast back to the requester.',
          'Routers never forward Layer 2 ARP broadcasts between subnets.',
          'ICMP Echo Request/Reply verifies bidirectional L3 and L2 connectivity.',
        ],
        heading2: 'Diagnostic CLI Verification',
        body2: 'Verify ARP bindings and ICMP path latency directly from any workstation or router CLI.',
        codeExample: `PC1> ipconfig
  IPv4 Address: 192.168.10.10   Mask: 255.255.255.0   Gateway: 192.168.10.1
PC1> arp -a
  192.168.10.1    00:1A:2B:01:00:01   dynamic
PC1> ping 10.20.0.10
  Reply from 10.20.0.10: bytes=64 time=4ms TTL=63`,
        exercisePrompt: 'When PC-1 (192.168.1.10/24) sends a packet to 8.8.8.8, whose MAC address does PC-1 ARP for?',
        exerciseOptions: [
          '8.8.8.8 directly',
          'Its configured Default Gateway IP',
          'The DNS server IP',
          'Broadcast FF:FF:FF:FF:FF:FF only without ARP',
        ],
        exerciseAnswer: 'Its configured Default Gateway IP',
        exerciseHint: '8.8.8.8 is outside 192.168.1.0/24.',
        exerciseExplanation: 'For any off-subnet IP, Ethernet frames are addressed to the local default gateway MAC.',
        quiz: [
          {
            id: 'nf-3-q1',
            prompt: 'If ping succeeds to 192.168.1.1 (gateway) but fails to 10.0.2.10, which layer is most likely misconfigured?',
            options: ['Local copper cable', 'Switch MAC learning on LAN', 'Router routing table / return route', 'RJ45 pinout'],
            correctIndex: 2,
            explanation: 'Reachability to the gateway proves L1/L2 LAN works; failure beyond points to missing L3 routes, NAT, or firewall ACLs.',
          },
        ],
      },
    ],
  }),

  // 2. Network Devices
  buildCourse({
    id: 'course-network-devices',
    slug: 'network-devices',
    title: 'Network Devices',
    description:
      'Compare routers, Layer 2/3 switches, wireless APs, firewalls, servers, endpoints, IoT controllers, and GPON optical equipment.',
    difficulty: 'foundations',
    category: 'Hardware & Architecture',
    estimatedHours: 3,
    lessons: [
      {
        id: 'nd-1-roles',
        title: 'Forwarding Planes: Switches vs. Routers vs. Firewalls',
        summary: 'Select the right network device category based on forwarding plane and interface media.',
        durationMinutes: 18,
        contentType: 'reading',
        objectives: [
          'Differentiate Layer 2 switching from Layer 3 routing and stateful security filtering',
          'Match physical port types (FastEthernet, GigabitEthernet, TenGig, SFP+, GPON) to links',
        ],
        heading1: 'Device Roles Across Campus & ISP Topologies',
        body1:
          'Switches aggregate endpoints at Layer 2 using CAM/MAC tables and VLAN segmentation. Routers interconnect distinct IP networks and perform longest-prefix lookup. Security appliances enforce zone policies and ACLs. Multilayer switches combine wire-speed L2 switching with SVI inter-VLAN routing.',
        takeaways1: [
          'Access switches provide high-density copper/PoE ports for PCs, APs, and phones.',
          'Enterprise/Edge routers bridge LAN subnets to WAN, Serial, or Fiber ISP links.',
          'NGFW/UTM devices terminate untrusted uplinks and enforce inbound/outbound ACL rules.',
        ],
        heading2: 'Comparing Interface Speeds & Media',
        body2: 'Choose copper twisted-pair for short horizontal runs (<100 m) and fiber SFP/SFP+ for uplinks and long spans.',
        codeExample: `Switch> show interfaces status
Port              Type              Media          Speed
FastEthernet0/1   access-copper     RJ45 UTP       100 Mbps
GigabitEthernet0/1 uplink           RJ45 / SFP     1000 Mbps
TenGigabitEth0/1  trunk-uplink      SFP+ SMF       10000 Mbps`,
        exercisePrompt: 'Which device category connects endpoints inside the same broadcast domain and forwards frames by MAC address?',
        exerciseOptions: ['Edge Router', 'Layer 2 Switch', 'Passive Optical Splitter', 'VPN Concentrator'],
        exerciseAnswer: 'Layer 2 Switch',
        exerciseHint: 'Think CAM table + Ethernet frame forwarding.',
        exerciseExplanation: 'Layer 2 switches learn source MAC addresses and forward frames within a VLAN without decrementing IP TTL.',
        quiz: [
          {
            id: 'nd-1-q1',
            prompt: 'Why use a Multilayer (Layer 3) Switch at the distribution layer?',
            options: [
              'To replace optical fiber splitters',
              'To route between VLAN SVIs at hardware switching speeds',
              'To terminate analog DSL lines',
              'To eliminate the need for IP addresses',
            ],
            correctIndex: 1,
            explanation: 'Layer 3 switches host SVI interfaces (e.g., Vlan10, Vlan20) to route inter-VLAN traffic locally.',
          },
        ],
      },
      {
        id: 'nd-2-cabling',
        title: 'Physical Media, Cabling & Auto-MDIX',
        summary: 'Select straight-through, crossover, fiber, serial, and PON cables accurately between interfaces.',
        durationMinutes: 16,
        contentType: 'reading',
        objectives: [
          'Pair Cat5e/Cat6/Cat6a UTP, SMF/MMF fiber, Serial DCE/DTE, and PON fiber correctly',
          'Diagnose physical speed/duplex mismatches and admin-down vs link-down states',
        ],
        heading1: 'Selecting Valid Media Per Link Segment',
        body1:
          'Mismatched media prevents carrier negotiation. Copper Ethernet links use Cat5e/Cat6/Cat6a up to 100 m. Single-mode fiber (OS2, yellow jacket, 1310/1490/1550 nm) spans kilometers across campus and FTTH PON trunks, while multi-mode fiber (OM3/OM4, aqua) connects short data-center racks.',
        takeaways1: [
          'Administrative state = "shutdown" turns an interface off manually; Operational state = "down" means no carrier or peer mismatch.',
          'Fiber links require matching wavelength/mode and clean LC/SC connectors.',
        ],
        heading2: 'Checking Physical Interface Status',
        body2: 'Always verify both "adminState" and "operationalState" before debugging Layer 3 IP routing.',
        codeExample: `R1# show ip interface brief
Interface           IP-Address      Admin    Protocol   Link
GigabitEthernet0/0  192.168.1.1     up       up         Ethernet-Straight
GigabitEthernet0/1  10.0.0.1        up       down       [Fiber unplugged / Fault]`,
        exercisePrompt: 'What does an interface showing Admin = "up" and Protocol/Operational = "down" indicate?',
        exerciseOptions: [
          'The administrator issued "shutdown"',
          'No physical link/carrier or peer port is down',
          'Missing static route',
          'DNS server unreachable',
        ],
        exerciseAnswer: 'No physical link/carrier or peer port is down',
        exerciseHint: 'Admin state is enabled, so the issue is physical/cable/peer.',
        exerciseExplanation: 'Admin UP + Protocol DOWN indicates missing cable, cut fiber, or the remote endpoint is shutdown/unpowered.',
        quiz: [
          {
            id: 'nd-2-q1',
            prompt: 'Which fiber type is standard for long-haul ISP and GPON FTTH outside plant?',
            options: ['Cat5e UTP', 'Coaxial RG-6', 'Single-Mode Fiber (SMF / OS2)', 'Console Rollover'],
            correctIndex: 2,
            explanation: 'GPON operates at 1490 nm downstream and 1310 nm upstream over OS2 Single-Mode Fiber.',
          },
        ],
      },
      {
        id: 'nd-3-endpoints-iot',
        title: 'Endpoints, Servers, Wireless & Optical Access Gear',
        summary: 'Integrate PCs, servers, IoT gateways, wireless APs, and OLT/ONU hardware into unified designs.',
        durationMinutes: 15,
        contentType: 'reading',
        objectives: [
          'Understand IoT gateway bridging vs direct IP endpoints',
          'Distinguish residential gateways from enterprise routers and ONTs',
        ],
        heading1: 'Edge Diversity in Modern Networks',
        body1:
          'Modern networks combine enterprise endpoints (workstations, VoIP phones, servers), constrained IoT sensors bridged through an IoT Gateway or Home Automation Controller, and carrier access terminations (OLT + ONU/ONT). Each device exposes distinct interfaces (LAN, WAN, WLAN, Zigbee/RF-Mesh, GPON).',
        takeaways1: [
          'Servers run stateful services (DHCP, DNS, HTTP, FTP) that require static IP bindings.',
          'VoIP phones and APs often rely on PoE switches for data + DC power on one Cat6 run.',
        ],
        heading2: 'Validating Device Services & Gateway Config',
        body2: 'Ensure servers have static IPs matching the DNS/DHCP records handed out to clients.',
        codeExample: `Server-1> ipconfig
  IPv4: 192.168.10.50/24  GW: 192.168.10.1
  Services Active: DNS (corp.local -> 192.168.10.50), HTTP (:80), DHCP`,
        exercisePrompt: 'Why should DHCP/DNS servers almost always use static IP addresses rather than dynamic DHCP leases?',
        exerciseOptions: [
          'Static IPs prevent ARP requests',
          'Clients and routers depend on predictable, unchanging server IPs',
          'Servers cannot send Ethernet frames with dynamic IPs',
          'VLANs do not allow DHCP servers',
        ],
        exerciseAnswer: 'Clients and routers depend on predictable, unchanging server IPs',
        exerciseHint: 'If a DNS server IP changes unexpectedly, client lookups break.',
        exerciseExplanation: 'Infrastructure servers provide fixed destinations referenced by DHCP options, static routes, and firewall rules.',
        quiz: [
          {
            id: 'nd-3-q1',
            prompt: 'Which switch feature powers IP cameras and Wi-Fi access points directly over Ethernet cabling?',
            options: ['VLAN Trunking', 'PoE (Power over Ethernet)', 'NAT Overload', 'Proxy ARP'],
            correctIndex: 1,
            explanation: 'IEEE 802.3af/at/bt PoE delivers DC power alongside Gigabit Ethernet data.',
          },
        ],
      },
    ],
  }),

  // 3. Ethernet and Switching
  buildCourse({
    id: 'course-ethernet-switching',
    slug: 'ethernet-switching',
    title: 'Ethernet and Switching',
    description:
      'Examine IEEE 802.3 Ethernet frames, dynamic MAC address learning, flooding vs forwarding, broadcast domains, and switch port modes.',
    difficulty: 'foundations',
    category: 'Layer 2 Switching',
    estimatedHours: 3.5,
    prerequisites: ['Networking Fundamentals'],
    lessons: [
      {
        id: 'es-1-frame',
        title: 'IEEE 802.3 Ethernet Frame Anatomy',
        summary: 'Analyze Destination MAC, Source MAC, EtherType, 802.1Q tag, payload MTU, and FCS.',
        durationMinutes: 20,
        contentType: 'interactive-diagram',
        objectives: [
          'Identify each field of an Ethernet II frame',
          'Recognize unicast, multicast, and broadcast MAC addresses',
        ],
        heading1: 'Ethernet II Header & FCS',
        body1:
          'Every Ethernet frame begins with a 48-bit Destination MAC and 48-bit Source MAC, followed by an optional 4-byte 802.1Q VLAN tag and a 2-byte EtherType (0x0800 for IPv4, 0x0806 for ARP, 0x86DD for IPv6). The Frame Check Sequence (FCS) detects bit corruption.',
        takeaways1: [
          'FF:FF:FF:FF:FF:FF is the Layer 2 broadcast address flooded out all ports in the VLAN.',
          'Bit 0 of the first MAC octet distinguishes Unicast (0) vs Multicast (1).',
        ],
        diagramType: 'ethernet-frame',
        diagramTitle: 'Ethernet II / 802.1Q Frame Structure',
        diagramCaption: 'Layer 2 framing encapsulates IP/ARP payloads and guards integrity with CRC-32 FCS.',
        heading2: 'Reading MAC Addresses & OUI Prefixes',
        body2: 'The upper 24 bits identify the vendor OUI; the lower 24 bits uniquely identify the interface.',
        codeExample: `Ethernet II Frame:
  Dst MAC: FF:FF:FF:FF:FF:FF (Broadcast)
  Src MAC: 02:42:AC:11:00:02 (Locally Administered Unicast)
  Type:    0x0806 (ARP)
  FCS:     CRC32 Valid`,
        exercisePrompt: 'Which EtherType value identifies an IPv4 packet inside an Ethernet II frame?',
        exerciseOptions: ['0x0806', '0x0800', '0x8100', '0x86DD'],
        exerciseAnswer: '0x0800',
        exerciseHint: '0x0806 is ARP and 0x86DD is IPv6.',
        exerciseExplanation: '0x0800 identifies IPv4; 0x8100 marks an 802.1Q VLAN TPID header.',
        quiz: [
          {
            id: 'es-1-q1',
            prompt: 'What is the maximum standard Ethernet payload (MTU) before fragmentation?',
            options: ['512 bytes', '1024 bytes', '1500 bytes', '9000 bytes'],
            correctIndex: 2,
            explanation: 'Standard IEEE 802.3 Ethernet MTU is 1500 bytes (jumbo frames extend to 9000 bytes).',
          },
        ],
      },
      {
        id: 'es-2-mac-learning',
        title: 'Dynamic MAC Table Learning & Flooding',
        summary: 'Follow how switches populate CAM tables on ingress and handle unknown unicast frames.',
        durationMinutes: 22,
        contentType: 'cli-drill',
        objectives: [
          'Trace source MAC learning vs destination MAC lookup',
          'Predict when a switch floods vs forwards a frame out one port',
        ],
        heading1: 'Learn on Ingress, Forward on Egress',
        body1:
          'When a switch receives a frame on Fa0/1, it ALWAYS records (Source MAC -> Fa0/1, VLAN) in its MAC address table. Next, it looks up Destination MAC: if known, it forwards out that single port; if unknown unicast or FF:FF:FF:FF:FF:FF broadcast, it floods out every OTHER active port in the same VLAN.',
        takeaways1: [
          'Switches NEVER learn destination MACs from packet destinations — only source MACs on arrival.',
          'Unknown unicast flooding stops once the target replies and the switch learns its port.',
        ],
        heading2: 'Inspecting the Switch MAC Table',
        body2: 'Use "show mac address-table" in switch CLI to verify learned port bindings.',
        codeExample: `SW1# show mac address-table
Vlan    Mac Address       Type        Ports
----    -----------       --------    -----
   1    00:50:79:66:01:01 DYNAMIC     Fa0/1
   1    00:50:79:66:01:02 DYNAMIC     Fa0/2`,
        exercisePrompt: 'Switch SW1 receives a frame from PC-A on Fa0/1 destined for PC-B whose MAC is not yet in SW1’s MAC table. What does SW1 do?',
        exerciseOptions: [
          'Drops the frame silently',
          'Learns PC-A on Fa0/1 and floods the frame out all other active ports in that VLAN',
          'Sends an ICMP Unreachable message',
          'Forwards the frame back out Fa0/1',
        ],
        exerciseAnswer: 'Learns PC-A on Fa0/1 and floods the frame out all other active ports in that VLAN',
        exerciseHint: 'Split-horizon prevents sending out the ingress port Fa0/1.',
        exerciseExplanation: 'Switches learn the source MAC immediately and flood unknown unicasts within the ingress VLAN.',
        quiz: [
          {
            id: 'es-2-q1',
            prompt: 'Will a Layer 2 switch ever forward a frame back out the same physical port it arrived on?',
            options: ['Yes, for broadcasts', 'No, never in standard bridging', 'Only when VLAN 1 is used', 'Only at 10 Gbps'],
            correctIndex: 1,
            explanation: 'Split-horizon bridging forbids forwarding frames back onto their ingress port.',
          },
        ],
      },
      {
        id: 'es-3-domains',
        title: 'Collision Domains, Broadcast Domains & Port Security',
        summary: 'Understand why full-duplex switching eliminates collisions and how VLANs scope broadcasts.',
        durationMinutes: 18,
        contentType: 'reading',
        objectives: [
          'Count collision and broadcast domains across hubs, switches, and routers',
          'Apply access switch best practices including port descriptions and shutdown of unused ports',
        ],
        heading1: 'Isolation Boundaries',
        body1:
          'Every active switch port forms its own dedicated collision domain (zero collisions under full-duplex Ethernet). However, all ports in the same VLAN share one broadcast domain. Only a router (or Layer 3 SVI) terminates a broadcast domain.',
        takeaways1: [
          '10-port switch in default VLAN 1 = 10 collision domains, 1 broadcast domain.',
          'Each router interface or VLAN creates a separate broadcast domain.',
        ],
        heading2: 'Hardening Access Switch Ports',
        body2: 'Assign descriptive labels and shut down unused ports.',
        codeExample: `SW1(config)# interface FastEthernet0/24
SW1(config-if)# description UNUSED-PORT
SW1(config-if)# shutdown`,
        exercisePrompt: 'A 24-port Layer 2 switch has 12 ports in VLAN 10 and 12 ports in VLAN 20 (all active). How many broadcast domains exist?',
        exerciseOptions: ['1', '2', '12', '24'],
        exerciseAnswer: '2',
        exerciseHint: 'Each VLAN is an independent Layer 2 broadcast domain.',
        exerciseExplanation: 'Broadcasts inside VLAN 10 stay in VLAN 10 and never cross into VLAN 20 without L3 routing.',
        quiz: [
          {
            id: 'es-3-q1',
            prompt: 'Which device separates Layer 2 broadcast domains?',
            options: ['Unmanaged Switch', 'Passive Hub', 'Router', 'Media Converter'],
            correctIndex: 2,
            explanation: 'Routers do not forward L2 broadcasts between routed subnets.',
          },
        ],
      },
    ],
  }),

  // 4. VLANs
  buildCourse({
    id: 'course-vlans',
    slug: 'vlans',
    title: 'VLANs',
    description:
      'Segment switches logically with IEEE 802.1Q VLANs, configure access vs trunk links, enforce allowed VLAN lists, and route across SVIs/subinterfaces.',
    difficulty: 'associate',
    category: 'Layer 2 Switching',
    estimatedHours: 3.5,
    prerequisites: ['Ethernet and Switching'],
    lessons: [
      {
        id: 'vl-1-access',
        title: 'VLAN Segmentation & Access Ports',
        summary: 'Create isolated department VLANs and assign switchports in access mode.',
        durationMinutes: 20,
        contentType: 'interactive-diagram',
        objectives: [
          'Configure named VLANs on managed switches',
          'Assign host-facing ports to specific access VLANs',
        ],
        heading1: 'Logical Segmentation on Shared Hardware',
        body1:
          'Virtual LANs (VLANs) allow one physical switch to host multiple isolated Layer 2 broadcast domains (e.g., VLAN 10 Sales, VLAN 20 Engineering, VLAN 99 Management). Hosts in different VLANs cannot exchange frames directly—even if plugged into adjacent ports—unless routed at Layer 3.',
        takeaways1: [
          'Access ports carry traffic for exactly one untagged VLAN.',
          'Matching IP subnets should align 1-to-1 with VLAN IDs (e.g., VLAN 10 = 192.168.10.0/24).',
        ],
        diagramType: 'vlan-tagging',
        diagramTitle: '802.1Q Access Ports & Tagged Trunk Links',
        diagramCaption: 'Switches insert 4-byte 802.1Q VLAN tags on trunks and strip them toward access endpoints.',
        heading2: 'Switch VLAN & Access Port CLI',
        body2: 'Define VLAN entries globally before binding access ports.',
        codeExample: `SW1(config)# vlan 10
SW1(config-vlan)# name USERS
SW1(config)# interface FastEthernet0/1
SW1(config-if)# switchport mode access
SW1(config-if)# switchport access vlan 10`,
        exercisePrompt: 'Why do two PCs plugged into the same switch fail to ping each other if PC-1 is on VLAN 10 and PC-2 is on VLAN 20 without a router?',
        exerciseOptions: [
          'Switches block ICMP by default',
          'VLANs isolate Layer 2 broadcast/forwarding domains; L3 routing is required between VLANs',
          'Access ports drop ARP replies',
          'VLAN 20 requires fiber cables',
        ],
        exerciseAnswer: 'VLANs isolate Layer 2 broadcast/forwarding domains; L3 routing is required between VLANs',
        exerciseHint: 'Each VLAN behaves as an isolated virtual switch.',
        exerciseExplanation: 'Without a router or Layer 3 SVI bridging VLAN 10 and VLAN 20, frames in VLAN 10 never enter VLAN 20.',
        quiz: [
          {
            id: 'vl-1-q1',
            prompt: 'What happens if an access port is assigned to VLAN 30, but VLAN 30 is missing or disabled in the switch VLAN database?',
            options: [
              'Traffic falls back to VLAN 1',
              'Frames for VLAN 30 are dropped on that switch',
              'The switch promotes the port to trunk mode',
              'It bypasses ACL checks',
            ],
            correctIndex: 1,
            explanation: 'A switch must have the VLAN defined/active in its VLAN database to switch frames for that VLAN.',
          },
        ],
      },
      {
        id: 'vl-2-trunks',
        title: '802.1Q Trunking & Allowed VLAN Pruning',
        summary: 'Carry multiple tagged VLANs across switch-to-switch and switch-to-router uplinks.',
        durationMinutes: 22,
        contentType: 'cli-drill',
        objectives: [
          'Configure switchport mode trunk and allowed VLAN lists',
          'Diagnose trunk VLAN mismatches between connected switches',
        ],
        heading1: 'Multiplexing Multiple VLANs Over One Link',
        body1:
          'When VLAN 10 and VLAN 20 span two switches, using separate cables per VLAN wastes ports. An 802.1Q trunk inserts a 4-byte tag containing the 12-bit VLAN ID (VID 1..4094) into each frame so the receiving switch demultiplexes traffic into the correct VLAN.',
        takeaways1: [
          'Both ends of an inter-switch trunk must permit the required VLAN IDs.',
          'Pruning unused VLANs on trunks limits unnecessary broadcast flooding.',
        ],
        heading2: 'Configuring & Verifying 802.1Q Trunks',
        body2: 'Configure trunk mode and explicit allowed VLAN lists on GigabitEthernet uplinks.',
        codeExample: `SW1(config)# interface GigabitEthernet0/1
SW1(config-if)# switchport mode trunk
SW1(config-if)# switchport trunk allowed vlan 10,20,30
SW1# show interfaces trunk`,
        exercisePrompt: 'PC-1 (VLAN 20) on SW1 cannot reach PC-2 (VLAN 20) on SW2. SW1 Gi0/1 allows VLANs 10,20 while SW2 Gi0/1 allows only VLAN 10. What is the root cause?',
        exerciseOptions: [
          'VLAN 20 is pruned/disallowed on SW2 trunk port Gi0/1',
          'ARP does not work over trunks',
          'PC-1 needs a /30 mask',
          '802.1Q only supports 1 VLAN per trunk',
        ],
        exerciseAnswer: 'VLAN 20 is pruned/disallowed on SW2 trunk port Gi0/1',
        exerciseHint: 'Check both sides of the trunk allowed VLAN list.',
        exerciseExplanation: 'SW2 drops incoming frames tagged for VLAN 20 because VLAN 20 is absent from SW2 Gi0/1 trunk allowed list.',
        quiz: [
          {
            id: 'vl-2-q1',
            prompt: 'How large is an IEEE 802.1Q VLAN tag inserted into an Ethernet frame?',
            options: ['2 bytes', '4 bytes', '8 bytes', '16 bytes'],
            correctIndex: 1,
            explanation: 'An 802.1Q header adds 4 bytes (2-byte TPID 0x8100 + 2-byte TCI with 12-bit VID).',
          },
        ],
      },
      {
        id: 'vl-3-intervlan',
        title: 'Inter-VLAN Routing (Router-on-a-Stick & SVIs)',
        summary: 'Route traffic between segregated VLANs using router trunk gateways or Layer 3 switch SVIs.',
        durationMinutes: 25,
        contentType: 'cli-drill',
        objectives: [
          'Design Router-on-a-Stick subinterface / VLAN gateway addressing',
          'Configure Switch Virtual Interfaces (SVIs) on Layer 3 switches',
        ],
        heading1: 'Connecting Segregated VLANs Through Layer 3',
        body1:
          'There are two primary methods for inter-VLAN routing: (1) Router-on-a-Stick, where a single trunk link connects a switch to a router handling 802.1Q VLAN subinterfaces/gateways; (2) Layer 3 Multilayer Switch SVIs ("interface Vlan10"), which forward packets in hardware between VLANs.',
        takeaways1: [
          'Every host in VLAN X must use the router/SVI IP in VLAN X as its Default Gateway.',
          'The switch port facing the router in Router-on-a-Stick MUST be a trunk permitting all routed VLANs.',
        ],
        heading2: 'SVI & Trunk Uplink Example',
        body2: 'Configure Layer 3 SVI interfaces or router trunk subinterfaces with non-overlapping subnets.',
        codeExample: `L3-SW1(config)# ip routing
L3-SW1(config)# interface Vlan10
L3-SW1(config-if)# ip address 192.168.10.1 255.255.255.0
L3-SW1(config-if)# no shutdown
L3-SW1(config)# interface Vlan20
L3-SW1(config-if)# ip address 192.168.20.1 255.255.255.0`,
        exercisePrompt: 'In a Router-on-a-Stick topology, why must the switch port connected to the router be configured as a trunk?',
        exerciseOptions: [
          'Access ports cannot run Gigabit speed',
          'The router must receive and transmit tagged frames for multiple VLANs over one link',
          'Routers do not understand untagged Ethernet',
          'Trunks double the link bandwidth',
        ],
        exerciseAnswer: 'The router must receive and transmit tagged frames for multiple VLANs over one link',
        exerciseHint: 'One physical router link multiplexes VLAN 10, VLAN 20, etc.',
        exerciseExplanation: 'Trunking keeps VLAN tags intact up to the router so each VLAN subinterface processes its own subnet.',
        quiz: [
          {
            id: 'vl-3-q1',
            prompt: 'Which global command enables inter-VLAN forwarding on a multilayer switch?',
            options: ['ip route-enable', 'ip routing', 'switchport trunk', 'vlan active'],
            correctIndex: 1,
            explanation: '"ip routing" activates the Layer 3 forwarding plane on a multilayer switch.',
          },
        ],
      },
    ],
  }),

  // 5. Routing Fundamentals
  buildCourse({
    id: 'course-routing-fundamentals',
    slug: 'routing-fundamentals',
    title: 'Routing Fundamentals',
    description:
      'Understand IP forwarding tables, connected vs local vs static routes, longest-prefix matching (LPM), TTL handling, and asymmetric routing pitfalls.',
    difficulty: 'associate',
    category: 'Layer 3 Routing',
    estimatedHours: 3,
    prerequisites: ['Networking Fundamentals'],
    lessons: [
      {
        id: 'rf-1-table',
        title: 'Inside the IPv4 Routing Table',
        summary: 'Interpret Connected (C), Local (L), Static (S), and Default (S*) RIB entries.',
        durationMinutes: 20,
        contentType: 'reading',
        objectives: [
          'Distinguish C (subnet), L (/32 host interface), and S (static) route codes',
          'Predict when a router populates a Connected route automatically',
        ],
        heading1: 'How Routers Learn Directly Connected Networks',
        body1:
          'When you assign an IP address/mask to an interface and bring it UP ("no shutdown" + physical link UP), the router automatically installs two routes: a Connected (C) route for the subnet and a Local (L) /32 route for the interface IP itself. Down interfaces vanish from the active forwarding table.',
        takeaways1: [
          'Directly connected routes always have metric 0 and highest trust over static routes of equal prefix length.',
          'If an interface goes down/down or up/down, its Connected route is withdrawn.',
        ],
        heading2: 'Reading "show ip route"',
        body2: 'Examine connected and static routes in the NetVerse Lab router CLI.',
        codeExample: `R1# show ip route
C    192.168.10.0/24 is directly connected, GigabitEthernet0/0
L    192.168.10.1/32 is directly connected, GigabitEthernet0/0
S    10.20.0.0/24 [1/0] via 172.16.0.2
S*   0.0.0.0/0 [1/0] via 203.0.113.1`,
        exercisePrompt: 'Why might a valid Connected route disappear from "show ip route" after unplugging a cable?',
        exerciseOptions: [
          'Static routes override connected routes',
          'Routes tied to down operational interfaces are removed from active forwarding',
          'ARP cache expired',
          'The hostname changed',
        ],
        exerciseAnswer: 'Routes tied to down operational interfaces are removed from active forwarding',
        exerciseHint: 'A router cannot forward packets out a dead physical link.',
        exerciseExplanation: 'Only UP/UP interfaces install active Connected routes into the RIB/FIB.',
        quiz: [
          {
            id: 'rf-1-q1',
            prompt: 'What does route code "S*" signify in a routing table?',
            options: ['Switched local route', 'Static candidate default route (0.0.0.0/0)', 'Secure VPN tunnel', 'Serial interface'],
            correctIndex: 1,
            explanation: 'S* marks a static default route matching 0.0.0.0/0 when no longer prefix matches.',
          },
        ],
      },
      {
        id: 'rf-2-lpm',
        title: 'Longest Prefix Match (LPM) Forwarding',
        summary: 'Trace how routers break ties among overlapping prefixes regardless of route type.',
        durationMinutes: 22,
        contentType: 'interactive-diagram',
        objectives: [
          'Apply Longest Prefix Match across /0, /16, /24, and /32 prefixes',
          'Understand Administrative Distance vs prefix specificity',
        ],
        heading1: 'Specificity Always Wins First',
        body1:
          'When forwarding a packet to 10.20.4.55, a router tests every active route whose masked network matches the destination IP. The matching entry with the LARGEST CIDR prefix length wins—even if a /16 has a lower Administrative Distance or metric than a /24.',
        takeaways1: [
          'Order of precedence: (1) Longest prefix (/32 beats /24 beats /16 beats /0), (2) Route source/AD, (3) Lowest metric.',
          'Packet forwarding requires BOTH a forward route AND a valid return route from destination back to source.',
        ],
        diagramType: 'routing-lpm',
        diagramTitle: 'Longest Prefix Match Tie-Breaker',
        diagramCaption: '/24 matches more bits of 10.20.4.55 than /16 or /0 and wins egress selection.',
        heading2: 'Tracing LPM Decisions',
        body2: 'Predict which egress next-hop is selected for a packet to 10.20.4.55.',
        codeExample: `Candidates matching 10.20.4.55:
  1. 0.0.0.0/0    via 203.0.113.1  -> 0 matching bits
  2. 10.20.0.0/16 via 172.16.0.2   -> 16 matching bits
  3. 10.20.4.0/24 via 172.16.1.2   -> 24 matching bits (WINNER)`,
        exercisePrompt: 'A router knows 172.16.0.0/16 via Gi0/0, 172.16.8.0/24 via Gi0/1, and 0.0.0.0/0 via Gi0/2. Which interface forwards traffic to 172.16.8.99?',
        exerciseOptions: ['Gi0/0', 'Gi0/1', 'Gi0/2', 'Load-balanced across Gi0/0 and Gi0/1'],
        exerciseAnswer: 'Gi0/1',
        exerciseHint: 'Compare prefix lengths /16 vs /24 vs /0.',
        exerciseExplanation: '/24 is more specific than /16 and /0, so Gi0/1 wins via Longest Prefix Match.',
        quiz: [
          {
            id: 'rf-2-q1',
            prompt: 'PC-A pings PC-B across two routers R1 and R2. Echo Request arrives at PC-B, yet ping times out. What is the most common routing bug?',
            options: [
              'PC-B uses a crossover cable',
              'R2 or PC-B lacks a return route back to PC-A’s subnet',
              'ICMP Echo Request has TTL 64',
              'PC-A has an Ethernet MAC address',
            ],
            correctIndex: 1,
            explanation: 'IP routing is unidirectional per router; bidirectional ping requires both forward and return paths.',
          },
        ],
      },
      {
        id: 'rf-3-ttl-hop',
        title: 'TTL, Loop Prevention & Traceroute Mechanics',
        summary: 'See how TTL expiration powers traceroute and guards against forwarding loops.',
        durationMinutes: 15,
        contentType: 'reading',
        objectives: [
          'Explain how traceroute discovers each hop IP along a routed path',
          'Calculate remaining TTL at destination hops',
        ],
        heading1: 'Hop-by-Hop TTL Decrement',
        body1:
          'Every IP packet starts with an initial Time To Live (commonly 64 or 128). Each Layer 3 hop decrements TTL by 1 before forwarding. If a misconfigured pair of static routes bounces a packet between R1 and R2, TTL hits 0 and triggers an ICMP Time Exceeded drop rather than saturating links indefinitely.',
        takeaways1: [
          'Traceroute sends probes with TTL=1, TTL=2, TTL=3... recording each router that replies Time Exceeded.',
          'Maximum hop limits prevent infinite packet amplification.',
        ],
        heading2: 'Sample Traceroute Output',
        body2: 'Each line reveals one L3 router along the forward path.',
        codeExample: `PC1> traceroute 10.30.0.10
  1   2 ms   192.168.10.1  (R1)
  2   5 ms   172.16.0.2    (R2)
  3   7 ms   10.30.0.10    (Server-2)`,
        exercisePrompt: 'What happens when a router receives a transit packet whose IPv4 TTL equals 1 and the destination is on another subnet?',
        exerciseOptions: [
          'It resets TTL to 64 and forwards it',
          'It decrements TTL to 0, drops the packet, and emits ICMP Time Exceeded',
          'It floods the packet out all ports',
          'It converts the packet to ARP',
        ],
        exerciseAnswer: 'It decrements TTL to 0, drops the packet, and emits ICMP Time Exceeded',
        exerciseHint: 'Packets with TTL reaching 0 cannot be forwarded further.',
        exerciseExplanation: 'Routers drop transit packets whose TTL decrements to 0 to terminate routing loops.',
        quiz: [
          {
            id: 'rf-3-q1',
            prompt: 'PC-1 sends ping with TTL=64 through 3 routers to Server-1. What TTL does Server-1 receive?',
            options: ['64', '63', '61', '60'],
            correctIndex: 2,
            explanation: 'Each of the 3 routers decrements TTL by 1: 64 - 3 = 61.',
          },
        ],
      },
    ],
  }),

  // 6. Static Routing
  buildCourse({
    id: 'course-static-routing',
    slug: 'static-routing',
    title: 'Static Routing',
    description:
      'Design deterministic multi-hop paths using static network routes, default gateways of last resort (0.0.0.0/0), and floating backup routes.',
    difficulty: 'associate',
    category: 'Layer 3 Routing',
    estimatedHours: 3,
    prerequisites: ['Routing Fundamentals'],
    lessons: [
      {
        id: 'sr-1-next-hop',
        title: 'Next-Hop Static Routes & Bidirectional Paths',
        summary: 'Configure explicit static routes across multi-router transit topologies.',
        durationMinutes: 20,
        contentType: 'cli-drill',
        objectives: [
          'Write static route syntax (destination, mask, next-hop IP)',
          'Ensure symmetric forward and reverse routes across transit links',
        ],
        heading1: 'Static Route Configuration Syntax',
        body1:
          'Static routes explicitly inform a router how to reach remote prefixes via a directly reachable next-hop router IP. Because routers do not advertise static entries automatically, every intermediate router needs routes in both directions.',
        takeaways1: [
          'Next-hop IP must belong to a directly connected active subnet on the local router.',
          'Always verify reachability end-to-end with ping and traceroute after adding static entries.',
        ],
        heading2: 'Two-Router Transit Example',
        body2: 'Connect LAN A (192.168.10.0/24) on R1 to LAN B (192.168.20.0/24) on R2 across 10.0.0.0/30.',
        codeExample: `R1(config)# ip route 192.168.20.0 255.255.255.0 10.0.0.2
R2(config)# ip route 192.168.10.0 255.255.255.0 10.0.0.1`,
        exercisePrompt: 'On R1 (connected to R2 via 10.0.0.0/30 where R1=.1 and R2=.2), what next-hop IP routes traffic toward R2’s LAN 192.168.20.0/24?',
        exerciseOptions: ['10.0.0.1', '10.0.0.2', '192.168.20.1', '255.255.255.0'],
        exerciseAnswer: '10.0.0.2',
        exerciseHint: 'Point to the neighboring router interface on the shared transit subnet.',
        exerciseExplanation: 'R1 hands packets to R2’s transit interface 10.0.0.2.',
        quiz: [
          {
            id: 'sr-1-q1',
            prompt: 'Why is a static route next-hop required to be reachable on a local connected subnet?',
            options: [
              'So the router can ARP for the next-hop MAC on the egress interface',
              'So DNS resolves the next-hop hostname',
              'To enable DHCP leases on WAN links',
              'Because Ethernet frames carry two IPs',
            ],
            correctIndex: 0,
            explanation: 'Next-hop resolution requires L2 framing to an adjacent router on an active local interface.',
          },
        ],
      },
      {
        id: 'sr-2-default',
        title: 'Default Routes (0.0.0.0/0) at Network Edges',
        summary: 'Simplify stub/branch routers by pointing all unknown destinations toward upstream core/ISP gateways.',
        durationMinutes: 18,
        contentType: 'cli-drill',
        objectives: [
          'Configure 0.0.0.0 0.0.0.0 default routes on stub branch routers',
          'Avoid creating default-route loops between peer routers',
        ],
        heading1: 'Gateway of Last Resort',
        body1:
          'A stub router with a single upstream path does not need hundreds of individual remote prefixes. Configuring "ip route 0.0.0.0 0.0.0.0 <upstream-ip>" sends every destination lacking a more specific local match toward the upstream gateway.',
        takeaways1: [
          'Never point two routers’ default routes at each other (R1 -> R2 and R2 -> R1 causes an instant loop for unknown IPs).',
          'Core/ISP routers still need specific routes back to each branch LAN.',
        ],
        heading2: 'Stub Branch Default Route CLI',
        body2: 'Point Branch-R1 unknown traffic upstream while Core-RTR keeps specific branch summary routes.',
        codeExample: `Branch-R1(config)# ip route 0.0.0.0 0.0.0.0 172.16.0.1
Core-RTR(config)# ip route 192.168.50.0 255.255.255.0 172.16.0.2`,
        exercisePrompt: 'What happens if R1 has default route 0.0.0.0/0 -> R2 and R2 has default route 0.0.0.0/0 -> R1 when someone pings an unreachable IP 198.51.100.77?',
        exerciseOptions: [
          'R1 translates it with NAT',
          'The packet bounces back and forth until TTL expires',
          'The switch terminates the loop at Layer 2',
          'Both routers drop it immediately before forwarding',
        ],
        exerciseAnswer: 'The packet bounces back and forth until TTL expires',
        exerciseHint: 'Neither router has a more specific match, so each forwards to the other.',
        exerciseExplanation: 'Mutually pointing default routes create a routing loop resolved only by TTL expiration.',
        quiz: [
          {
            id: 'sr-2-q1',
            prompt: 'Which CIDR notation represents an IPv4 default route?',
            options: ['255.255.255.255/32', '127.0.0.0/8', '0.0.0.0/0', '169.254.0.0/16'],
            correctIndex: 2,
            explanation: '0.0.0.0/0 matches 0 bits (all IPv4 addresses) as lowest-specificity fallback.',
          },
        ],
      },
      {
        id: 'sr-3-floating',
        title: 'Summary Routes & Floating Backup Metrics',
        summary: 'Aggregate contiguous subnets and prioritize primary vs backup static paths using metrics.',
        durationMinutes: 18,
        contentType: 'reading',
        objectives: [
          'Summarize contiguous /24 LANs into a single supernet route',
          'Use higher metric / AD values for backup static routes',
        ],
        heading1: 'Route Aggregation & Redundancy',
        body1:
          'Smaller routing tables speed up lookup and ease maintenance. Four contiguous /24 subnets (10.10.0.0/24 through 10.10.3.0/24) summarize cleanly into 10.10.0.0/22. Assigning metric 1 to primary WAN and metric 5 to backup WAN keeps backup dormant unless primary fails.',
        takeaways1: [
          'Floating static routes remain unused as long as the primary lower-metric path is up.',
          'Summarization requires contiguous power-of-two blocks aligned on boundary.',
        ],
        heading2: 'Primary & Backup Static Entries',
        body2: 'Configure primary and floating static routes with distinct metrics.',
        codeExample: `R1(config)# ip route 10.10.0.0 255.255.252.0 172.16.0.2 1
R1(config)# ip route 10.10.0.0 255.255.252.0 172.16.1.2 10`,
        exercisePrompt: 'What is the tightest summary CIDR covering 192.168.0.0/24, 192.168.1.0/24, 192.168.2.0/24, and 192.168.3.0/24?',
        exerciseOptions: ['192.168.0.0/23', '192.168.0.0/22', '192.168.0.0/21', '192.168.0.0/16'],
        exerciseAnswer: '192.168.0.0/22',
        exerciseHint: '4 blocks of /24 subtract 2 prefix bits (24 - 2 = 22).',
        exerciseExplanation: '192.168.0.0/22 spans 192.168.0.0 through 192.168.3.255.',
        quiz: [
          {
            id: 'sr-3-q1',
            prompt: 'When does a floating static route with metric 10 become active over a primary route with metric 1?',
            options: [
              'Every odd packet',
              'Only when the primary route’s egress interface/link goes down',
              'Whenever traffic exceeds 100 Mbps',
              'Never',
            ],
            correctIndex: 1,
            explanation: 'When the primary egress goes down, its candidate route is withdrawn and the floating backup takes over.',
          },
        ],
      },
    ],
  }),

  // 7. Dynamic Routing
  buildCourse({
    id: 'course-dynamic-routing',
    slug: 'dynamic-routing',
    title: 'Dynamic Routing',
    description:
      'Learn link-state (OSPF) and path-vector (BGP) concepts, Hello adjacencies, cost metrics, autonomous systems, and how static vs dynamic convergence compare.',
    difficulty: 'professional',
    category: 'Layer 3 Routing',
    estimatedHours: 3.5,
    prerequisites: ['Static Routing'],
    lessons: [
      {
        id: 'dr-1-concepts',
        title: 'IGP vs EGP & Link-State Fundamentals',
        summary: 'Compare Interior Gateway Protocols (OSPF/IS-IS) with Exterior Gateway Protocols (BGP).',
        durationMinutes: 20,
        contentType: 'reading',
        objectives: [
          'Distinguish distance-vector, link-state, and path-vector protocol families',
          'Understand Autonomous System (AS) boundaries in ISP networks',
        ],
        heading1: 'Why Dynamic Routing Scales Beyond Static Routes',
        body1:
          'As enterprise and ISP networks grow beyond a handful of routers, maintaining manual static routes becomes error-prone. Dynamic protocols exchange reachability updates, detect neighbor loss via keepalives/Hellos, and recalculate loop-free forwarding paths automatically.',
        takeaways1: [
          'OSPF is an Interior Gateway Protocol (IGP) running inside one organization using Dijkstra SPF.',
          'BGP is an Exterior Gateway Protocol (EGP) exchanging prefixes across Autonomous Systems on the Internet.',
        ],
        heading2: 'Administrative Distance Comparison',
        body2: 'Standard Cisco-style AD prioritizes route sources when multiple protocols learn the exact same prefix.',
        codeExample: `Route Source          Default Administrative Distance
Connected             0
Static                1
eBGP                  20
OSPF                  110
RIP                   120`,
        exercisePrompt: 'A router learns 10.50.0.0/24 via both OSPF (AD 110) and a Static route (AD 1). Which exact prefix enters the RIB?',
        exerciseOptions: ['OSPF', 'Static route', 'Both equal-cost', 'Neither'],
        exerciseAnswer: 'Static route',
        exerciseHint: 'Lower Administrative Distance is more trusted for identical prefixes.',
        exerciseExplanation: 'For the identical /24 prefix, AD 1 beats AD 110.',
        quiz: [
          {
            id: 'dr-1-q1',
            prompt: 'Which algorithm does OSPF use to calculate shortest loop-free paths?',
            options: ['Bellman-Ford', 'Dijkstra Shortest Path First (SPF)', 'Round Robin', 'CSMA/CD'],
            correctIndex: 1,
            explanation: 'OSPF builds a Link-State Database (LSDB) and runs Dijkstra SPF per area.',
          },
        ],
      },
      {
        id: 'dr-2-ospf',
        title: 'OSPF Areas, Router IDs & Cost Metrics',
        summary: 'Design single-area OSPF Area 0 topologies with loopback router IDs and interface bandwidth costs.',
        durationMinutes: 24,
        contentType: 'cli-drill',
        objectives: [
          'Define OSPF Process ID, Router-ID, Network statements, and Area 0 backbone',
          'Calculate OSPF cost = Reference Bandwidth / Interface Bandwidth',
        ],
        heading1: 'OSPF Backbone & Neighbor Adjacencies',
        body1:
          'OSPF uses Area 0 as the backbone area. Neighbors exchange Hello packets on shared segments; to form an adjacency, routers must match Area ID, Subnet/Mask, Hello/Dead timers, and MTU. Note: in NetVerse Lab’s deterministic packet engine, L3 forwarding uses Connected + Static + Default routes directly while OSPF syntax and topology design are modeled conceptually.',
        takeaways1: [
          'Reference bandwidth (default 100 Mbps, often raised to 10,000 Mbps) governs FastEthernet vs Gigabit vs 10G path cost.',
          'Loopback interfaces provide stable Router-IDs unaffected by physical cable flaps.',
        ],
        heading2: 'Standard OSPF Configuration Structure',
        body2: 'Match connected interfaces cleanly using wildcard masks inside router ospf mode.',
        codeExample: `R1(config)# router ospf 1
R1(config-router)# router-id 1.1.1.1
R1(config-router)# network 192.168.10.0 0.0.0.255 area 0
R1(config-router)# network 10.0.0.0 0.0.0.3 area 0
R1(config-router)# passive-interface GigabitEthernet0/0`,
        exercisePrompt: 'With default OSPF reference bandwidth (100 Mbps), what problem occurs between a 1 Gbps and a 10 Gbps link?',
        exerciseOptions: [
          '10 Gbps gets cost 0 and drops packets',
          'Both calculate to cost 1, preventing OSPF from preferring the 10 Gbps link',
          'OSPF refuses to run on GigabitEthernet',
          'Hello timers double automatically',
        ],
        exerciseAnswer: 'Both calculate to cost 1, preventing OSPF from preferring the 10 Gbps link',
        exerciseHint: 'OSPF integer cost has a minimum value of 1.',
        exerciseExplanation: '100/1000 = 0.1 -> clamped to 1, and 100/10000 -> clamped to 1 unless reference-bandwidth is increased.',
        quiz: [
          {
            id: 'dr-2-q1',
            prompt: 'Which OSPF area must all other multi-area OSPF areas connect to?',
            options: ['Area 1', 'Area 0 (Backbone)', 'Area 51', 'Area 255'],
            correctIndex: 1,
            explanation: 'All non-backbone areas exchange inter-area routes through Area 0.',
          },
        ],
      },
      {
        id: 'dr-3-bgp',
        title: 'BGP Autonomous Systems & ISP Edge Peering',
        summary: 'Understand how ISPs exchange public blocks using eBGP, AS-PATH selection, and route policies.',
        durationMinutes: 18,
        contentType: 'reading',
        objectives: [
          'Distinguish eBGP (between different ASes) from iBGP (within one AS)',
          'Identify key BGP path attributes (Weight, Local Pref, AS-PATH)',
        ],
        heading1: 'Policy-Driven Internet Routing',
        body1:
          'Unlike OSPF which optimizes pure bandwidth metric inside one domain, BGP chooses routes based on commercial peering policy and AS-PATH hop count. Public ISP blocks are announced via eBGP to transit providers and Internet Exchange peers.',
        takeaways1: [
          'eBGP runs over TCP port 179 between adjacent ISP/enterprise edge routers.',
          'Shorter AS-PATH wins when Weight and Local Preference tie.',
        ],
        heading2: 'eBGP Session Example',
        body2: 'Advertise a provider block /22 to an upstream transit ASN.',
        codeExample: `ISP-Edge(config)# router bgp 65100
ISP-Edge(config-router)# neighbor 198.51.100.1 remote-as 64512
ISP-Edge(config-router)# network 203.0.112.0 mask 255.255.252.0`,
        exercisePrompt: 'What transport protocol and port does BGP use to establish neighbor sessions?',
        exerciseOptions: ['UDP 520', 'TCP 179', 'IP Protocol 89', 'ICMP Echo'],
        exerciseAnswer: 'TCP 179',
        exerciseHint: 'Unlike OSPF (IP proto 89), BGP rides on reliable TCP.',
        exerciseExplanation: 'BGP establishes reliable TCP port 179 sessions with explicit neighbors.',
        quiz: [
          {
            id: 'dr-3-q1',
            prompt: 'How does BGP detect a routing loop across the Internet?',
            options: [
              'TTL decrement only',
              'If a router sees its own AS number in the AS_PATH attribute, it rejects the route',
              'By checking MAC addresses',
              'By using 802.1Q tags',
            ],
            correctIndex: 1,
            explanation: 'AS_PATH loop prevention drops any received BGP update already containing the local ASN.',
          },
        ],
      },
    ],
  }),

  // 8. Network Services
  buildCourse({
    id: 'course-network-services',
    slug: 'network-services',
    title: 'Network Services',
    description:
      'Configure and verify DHCP pools (DORA), DNS hostname resolution, HTTP/FTP application reachability, and NAT/PAT overload.',
    difficulty: 'associate',
    category: 'Infrastructure Services',
    estimatedHours: 3.5,
    prerequisites: ['Routing Fundamentals'],
    lessons: [
      {
        id: 'ns-1-dhcp',
        title: 'DHCP Pools, Options & DORA Handshake',
        summary: 'Automate host IP, subnet mask, default gateway, and DNS server assignment via DHCP.',
        durationMinutes: 20,
        contentType: 'interactive-diagram',
        objectives: [
          'Trace Discover -> Offer -> Request -> Acknowledge packets',
          'Align DHCP pool range, subnet mask, gateway, and DNS server options',
        ],
        heading1: 'Dynamic Host Configuration Protocol',
        body1:
          'DHCP removes manual static IP configuration errors across client subnets. A client sends a broadcast DHCP Discover; the DHCP server replies with an Offer reserving an available pool IP, Subnet Mask, Default Gateway (Option 3), and DNS Server (Option 6); the client confirms with Request and receives ACK.',
        takeaways1: [
          'Exclude static server and router IPs from the DHCP pool range to prevent IP conflicts.',
          'DHCP leases require L2 broadcast reachability (or an IP Helper/DHCP Relay across routed segments).',
        ],
        diagramType: 'dhcp-dora',
        diagramTitle: 'DHCP 4-Way DORA Exchange',
        diagramCaption: 'Clients acquire IPv4, subnet mask, gateway, and DNS parameters deterministically.',
        heading2: 'Configuring a Valid DHCP Scope',
        body2: 'Ensure startIp..endIp falls strictly inside the server interface subnet and excludes the router gateway.',
        codeExample: `DHCP Pool "LAN-USERS":
  Network:  192.168.10.0 / 255.255.255.0
  Range:    192.168.10.100 - 192.168.10.200
  Gateway:  192.168.10.1
  DNS:      192.168.10.50`,
        exercisePrompt: 'Why must a DHCP pool for 192.168.10.0/24 NOT start at 192.168.10.1 if the router LAN IP is 192.168.10.1?',
        exerciseOptions: [
          '192.168.10.1 is reserved for broadcast',
          'Leasing .1 to a client causes a Duplicate IP conflict with the default gateway',
          'DHCP cannot hand out odd numbers',
          'Subnet masks disallow .1',
        ],
        exerciseAnswer: 'Leasing .1 to a client causes a Duplicate IP conflict with the default gateway',
        exerciseHint: 'Think what happens when two NICs share the same IPv4 address.',
        exerciseExplanation: 'Excluding infrastructure IPs prevents duplicate-IP conflicts on the subnet.',
        quiz: [
          {
            id: 'ns-1-q1',
            prompt: 'What is the correct sequence of DHCP messages?',
            options: [
              'Offer -> Discover -> Request -> ACK',
              'Discover -> Offer -> Request -> ACK',
              'Request -> Discover -> Offer -> ACK',
              'SYN -> SYN-ACK -> ACK',
            ],
            correctIndex: 1,
            explanation: 'DORA stands for Discover, Offer, Request, Acknowledge.',
          },
        ],
      },
      {
        id: 'ns-2-dns-http',
        title: 'DNS Name Resolution & TCP/UDP Application Services',
        summary: 'Map hostnames to IPs via DNS A/CNAME records and validate HTTP/FTP services over TCP.',
        durationMinutes: 20,
        contentType: 'cli-drill',
        objectives: [
          'Configure DNS A records and test resolution via nslookup',
          'Verify TCP 3-way handshake reachability to HTTP (port 80) and FTP (port 21)',
        ],
        heading1: 'Resolving Names Before Connecting',
        body1:
          'Applications rarely hardcode IP addresses. First, a client sends a UDP port 53 DNS query to its configured DNS server. Once an A record IP is returned, the client initiates a TCP 3-way handshake (SYN, SYN-ACK, ACK) to the service port (e.g., HTTP 80 or FTP 21).',
        takeaways1: [
          'DNS requires BOTH IP reachability to the DNS server AND a valid record on that server.',
          'TCP fails if no listening service is enabled on the target port or a firewall ACL denies it.',
        ],
        heading2: 'Testing DNS & HTTP Reachability',
        body2: 'Verify DNS A-record resolution followed by HTTP transport test.',
        codeExample: `PC1> nslookup portal.corp.local
  Server:  192.168.10.50
  Name:    portal.corp.local
  Address: 192.168.10.50`,
        exercisePrompt: 'PC-1 can ping 192.168.10.50 directly, yet "ping portal.corp.local" fails with DNS resolution error. What is the first thing to check?',
        exerciseOptions: [
          'Ethernet cable between PC-1 and Switch',
          'PC-1’s configured DNS server IP and whether portal.corp.local exists in the DNS server records',
          'Router static routes to 0.0.0.0/0',
          'PC-1’s MAC address',
        ],
        exerciseAnswer: 'PC-1’s configured DNS server IP and whether portal.corp.local exists in the DNS server records',
        exerciseHint: 'IP connectivity works, so the failure is name-to-IP resolution.',
        exerciseExplanation: 'Verify client dnsServer setting and DNS service A/CNAME entries.',
        quiz: [
          {
            id: 'ns-2-q1',
            prompt: 'Which transport protocol and default port does standard DNS query resolution use?',
            options: ['TCP 80', 'UDP 53', 'TCP 21', 'UDP 67'],
            correctIndex: 1,
            explanation: 'Standard DNS lookups use UDP port 53 (falling back to TCP 53 for large zone/responses).',
          },
        ],
      },
      {
        id: 'ns-3-nat',
        title: 'NAT / PAT (Network Address Translation)',
        summary: 'Translate private RFC 1918 LAN addresses to public WAN IPs using dynamic PAT overload.',
        durationMinutes: 22,
        contentType: 'interactive-diagram',
        objectives: [
          'Distinguish Inside Local, Inside Global, Outside Local, and Outside Global addresses',
          'Configure NAT overload on edge routers connecting private LANs to public/ISP networks',
        ],
        heading1: 'Bridging Private LANs to Public Networks',
        body1:
          'RFC 1918 private blocks (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16) are unroutable on the public Internet. Edge routers rewrite the packet Source IP (and source port for PAT overload) on outbound WAN egress and maintain a translation table so return packets map cleanly back to the originating host.',
        takeaways1: [
          'PAT maps thousands of private hosts onto a single public WAN IP by tracking unique source ports.',
          'Inbound unsolicited connections from WAN require explicit port forwarding / static NAT.',
        ],
        diagramType: 'nat-pat',
        diagramTitle: 'Dynamic PAT (NAT Overload) Edge Translation',
        diagramCaption: 'Edge router rewrites private source IP:port to WAN public IP:translated-port.',
        heading2: 'Enabling Edge NAT in NetVerse Lab',
        body2: 'Enable NAT overload and verify public reachability from inside RFC 1918 clients.',
        codeExample: `Edge-RTR# show ip nat translations
Pro   Inside global         Inside local          Outside local        Outside global
icmp  203.0.113.2:40001     192.168.1.10:1        198.51.100.10:1      198.51.100.10:1`,
        exercisePrompt: 'Why can multiple LAN PCs share one single public WAN IP simultaneously using PAT?',
        exerciseOptions: [
          'Each PC uses a unique VLAN tag on the Internet',
          'The router assigns distinct translated source ports per session in its NAT table',
          'Switches rewrite public IP addresses',
          'DNS assigns multiple IPs per packet',
        ],
        exerciseAnswer: 'The router assigns distinct translated source ports per session in its NAT table',
        exerciseHint: 'PAT stands for Port Address Translation.',
        exerciseExplanation: 'Distinct translated source L4 ports / ICMP IDs multiplex multiple inside hosts onto one public IP.',
        quiz: [
          {
            id: 'ns-3-q1',
            prompt: 'Which IP range is valid RFC 1918 private addressing?',
            options: ['172.32.0.0/16', '192.168.0.0/16', '11.0.0.0/8', '198.51.100.0/24'],
            correctIndex: 1,
            explanation: 'RFC 1918 defines 10.0.0.0/8, 172.16.0.0/12 (172.16..172.31), and 192.168.0.0/16.',
          },
        ],
      },
    ],
  }),

  // 9. Wireless Networking
  buildCourse({
    id: 'course-wireless-networking',
    slug: 'wireless-networking',
    title: 'Wireless Networking',
    description:
      'Architect Wi-Fi 5/6/6E deployments with non-overlapping channels, SSID-to-VLAN bridging, WPA2/WPA3 security, and mesh/repeater trade-offs.',
    difficulty: 'associate',
    category: 'Wireless & Access',
    estimatedHours: 3,
    prerequisites: ['VLANs'],
    lessons: [
      {
        id: 'wn-1-rf',
        title: '2.4 GHz, 5 GHz & 6 GHz Channels & Interference',
        summary: 'Eliminate co-channel and adjacent-channel interference using 1, 6, 11 and 5 GHz channel plans.',
        durationMinutes: 18,
        contentType: 'interactive-diagram',
        objectives: [
          'Select non-overlapping channels in 2.4 GHz and 5 GHz bands',
          'Balance cell coverage vs throughput using transmit power control',
        ],
        heading1: 'RF Spectrum & Non-Overlapping Channel Reuse',
        body1:
          'In 2.4 GHz, each 20 MHz Wi-Fi channel spans multiple 5 MHz steps, leaving only Channels 1, 6, and 11 completely non-overlapping. Choosing Channel 3 overlaps both 1 and 6, degrading throughput for every client. 5 GHz and 6 GHz offer dozens of non-overlapping 20/40/80 MHz channels with lower interference.',
        takeaways1: [
          'Never assign adjacent 2.4 GHz APs to intermediate channels like 2, 3, 4, 8, or 9.',
          'High AP transmit power creates asymmetric client-to-AP links if smartphones transmit at lower power.',
        ],
        diagramType: 'wireless-rf',
        diagramTitle: '2.4 GHz Non-Overlapping Channels (1, 6, 11)',
        diagramCaption: 'Only Channels 1, 6, and 11 maintain zero spectral overlap in 2.4 GHz.',
        heading2: 'Multi-AP Channel Allocation',
        body2: 'Alternate channels across neighboring floors and rooms.',
        codeExample: `AP-Floor1-East:  2.4 GHz Ch 1  | 5 GHz Ch 36 (40 MHz)
AP-Floor1-West:  2.4 GHz Ch 6  | 5 GHz Ch 44 (40 MHz)
AP-Floor2-East:  2.4 GHz Ch 11 | 5 GHz Ch 149 (40 MHz)`,
        exercisePrompt: 'Why should adjacent 2.4 GHz access points never use Channels 1, 2, and 3?',
        exerciseOptions: [
          'Channel 2 only works for IoT sensors',
          'Channels 1, 2, and 3 overlap spectrally, creating severe adjacent-channel interference',
          '2.4 GHz does not support WPA3 on Channel 2',
          '5 GHz disables Channel 3',
        ],
        exerciseAnswer: 'Channels 1, 2, and 3 overlap spectrally, creating severe adjacent-channel interference',
        exerciseHint: 'Each Wi-Fi channel is 20–22 MHz wide across 5 MHz channel centers.',
        exerciseExplanation: 'Only Channels 1, 6, and 11 have zero overlap in 2.4 GHz.',
        quiz: [
          {
            id: 'wn-1-q1',
            prompt: 'Which set of 2.4 GHz channels provides three completely non-overlapping cells?',
            options: ['1, 4, 7', '1, 6, 11', '2, 7, 12', '3, 6, 9'],
            correctIndex: 1,
            explanation: '2412 MHz (Ch 1), 2437 MHz (Ch 6), and 2462 MHz (Ch 11) are spaced 25 MHz apart.',
          },
        ],
      },
      {
        id: 'wn-2-ssid-vlan',
        title: 'SSID-to-VLAN Bridging & WPA2/WPA3 Security',
        summary: 'Map Corporate and Guest SSIDs cleanly onto isolated wired VLANs via Access Points and Wireless Controllers.',
        durationMinutes: 20,
        contentType: 'reading',
        objectives: [
          'Bridge wireless clients onto corporate vs guest VLANs',
          'Configure WPA2-AES / WPA3-SAE authentication instead of deprecated WEP/TKIP',
        ],
        heading1: 'Bridging Airwaves to Wired VLANs',
        body1:
          'An enterprise Access Point does not typically NAT clients; it bridges 802.11 frames onto an 802.3 trunk port tagged with the VLAN mapped to that SSID (e.g., SSID "Corp-WiFi" -> VLAN 10, SSID "Guest-WiFi" -> VLAN 50). A Wireless LAN Controller (WLC) manages policies centrally across dozens of APs.',
        takeaways1: [
          'Always place Guest Wi-Fi on an isolated VLAN blocked by firewall ACLs from Corporate LANs.',
          'Ensure the switch port feeding the AP is a trunk allowing both management and client SSID VLANs.',
        ],
        heading2: 'AP Trunk & SSID Mapping Example',
        body2: 'Align switch trunk VLANs with AP SSID VLAN mappings.',
        codeExample: `SW-Access(config)# interface GigabitEthernet0/12
SW-Access(config-if)# description AP-Office-01
SW-Access(config-if)# switchport mode trunk
SW-Access(config-if)# switchport trunk allowed vlan 10,50`,
        exercisePrompt: 'Users on SSID "Guest-WiFi" (mapped to VLAN 50) fail to receive DHCP. Wired VLAN 50 ports work fine. What should you inspect on the switch port connected to the AP?',
        exerciseOptions: [
          'Check if VLAN 50 is permitted on the switch trunk port to the AP',
          'Switch the AP from 5 GHz to 2.4 GHz',
          'Replace Cat6 with serial cable',
          'Disable WPA2 encryption',
        ],
        exerciseAnswer: 'Check if VLAN 50 is permitted on the switch trunk port to the AP',
        exerciseHint: 'Broadcast DHCP Discover frames tagged VLAN 50 must traverse the AP-to-switch port.',
        exerciseExplanation: 'If the switch port only allows VLAN 10 or is in access mode, VLAN 50 frames from the AP are dropped.',
        quiz: [
          {
            id: 'wn-2-q1',
            prompt: 'Which wireless security standard uses Simultaneous Authentication of Equals (SAE) to resist offline dictionary attacks?',
            options: ['WEP', 'WPA-TKIP', 'WPA3-Personal', 'Open SSID'],
            correctIndex: 2,
            explanation: 'WPA3 replaces the 4-way PSK handshake with SAE (Dragonfly) key exchange.',
          },
        ],
      },
      {
        id: 'wn-3-mesh',
        title: 'Bridges, Mesh APs & Repeaters',
        summary: 'Evaluate throughput penalties of half-duplex single-radio repeaters versus wired backhaul and dual-band mesh.',
        durationMinutes: 15,
        contentType: 'reading',
        objectives: [
          'Compare Ethernet wired backhaul vs dedicated wireless bridge/mesh hops',
          'Plan point-to-point wireless bridges between adjacent buildings',
        ],
        heading1: 'Wireless Backhaul Trade-Offs',
        body1:
          'Single-radio wireless repeaters receive and retransmit on the same channel, halving effective throughput at every hop. Dedicated wireless bridges (PtP) use directional antennas to connect buildings, while tri-band Mesh APs reserve a dedicated 5/6 GHz radio for backhaul.',
        takeaways1: [
          'Wired Ethernet/Fiber backhaul to APs always delivers lowest latency and full airtime capacity.',
          'PtP wireless bridges act transparently like a Layer 2 link between two switches.',
        ],
        heading2: 'Building-to-Building Bridge Design',
        body2: 'Verify line-of-sight and Fresnel clearance for outdoor PtP links.',
        codeExample: `Building-A SW1 (Trunk) <-> PtP-Bridge-A  ~~~ 5 GHz Directional ~~~>  PtP-Bridge-B <-> Building-B SW2`,
        exercisePrompt: 'Why do single-radio Wi-Fi repeaters roughly halve usable client throughput?',
        exerciseOptions: [
          'Repeaters strip IP headers',
          'A single half-duplex radio cannot transmit to the client and receive from the root AP simultaneously',
          'TCP reduces window size on wireless links',
          'Ethernet cables limit speed to 10 Mbps',
        ],
        exerciseAnswer: 'A single half-duplex radio cannot transmit to the client and receive from the root AP simultaneously',
        exerciseHint: 'Every frame consumes airtime twice on the shared channel.',
        exerciseExplanation: 'Time-sharing a single channel between backhaul and client access cuts effective bandwidth by ~50%.',
        quiz: [
          {
            id: 'wn-3-q1',
            prompt: 'Which AP backhaul architecture preserves maximum client airtime and lowest latency?',
            options: [
              'Chained single-radio repeaters',
              'Wired Gigabit/PoE Ethernet backhaul per AP',
              '2.4 GHz mesh over Channel 3',
              'Bluetooth relay',
            ],
            correctIndex: 1,
            explanation: 'Wired Ethernet uplinks eliminate shared wireless backhaul contention.',
          },
        ],
      },
    ],
  }),

  // 10. Network Security
  buildCourse({
    id: 'course-network-security',
    slug: 'network-security',
    title: 'Network Security',
    description:
      'Enforce perimeter and internal segmentation using ACL rule ordering, zone-based firewalls (Inside/DMZ/Outside), IDS/IPS inspection, and VPN tunnels.',
    difficulty: 'professional',
    category: 'Security & Policy',
    estimatedHours: 4,
    prerequisites: ['Routing Fundamentals', 'VLANs'],
    lessons: [
      {
        id: 'sec-1-acl',
        title: 'Access Control Lists (ACLs) & Rule Ordering',
        summary: 'Author top-down permit/deny rules filtering by protocol, source/destination subnet, and TCP/UDP port.',
        durationMinutes: 22,
        contentType: 'cli-drill',
        objectives: [
          'Write ordered extended ACLs with specific rules above broad rules',
          'Place ACLs accurately on inbound vs outbound interfaces',
        ],
        heading1: 'Top-Down First-Match Evaluation',
        body1:
          'ACLs evaluate rules sequentially from rule 1 downward and stop at the very first matching entry. Placing a broad "deny ip any any" above a specific "permit tcp any host X eq 80" permanently blocks web traffic because evaluation never reaches the lower permit rule.',
        takeaways1: [
          'Most specific rules go first; general allow/deny rules go last.',
          'Always verify both direction (in/out) and affected interface ID.',
        ],
        heading2: 'Allowing HTTP While Blocking ICMP/FTP',
        body2: 'Filter untrusted traffic entering an internal server subnet.',
        codeExample: `FW1(config)# access-list 101 permit tcp 192.168.20.0 0.0.0.255 host 10.10.10.50 eq 80
FW1(config)# access-list 101 deny icmp 192.168.20.0 0.0.0.255 10.10.10.0 0.0.0.255
FW1(config)# access-list 101 permit ip any any`,
        exercisePrompt: 'Rule 1 is "deny ip any 10.0.0.0/24" and Rule 2 is "permit tcp any 10.0.0.10 eq 443". What happens to HTTPS traffic to 10.0.0.10?',
        exerciseOptions: [
          'Permitted by Rule 2',
          'Denied by Rule 1 because 10.0.0.10 matches 10.0.0.0/24 first',
          'Load-balanced between allow and deny',
          'Translated via NAT',
        ],
        exerciseAnswer: 'Denied by Rule 1 because 10.0.0.10 matches 10.0.0.0/24 first',
        exerciseHint: 'ACLs exit on the first match.',
        exerciseExplanation: 'Rule 1 matches all IP traffic to 10.0.0.0/24 before Rule 2 is ever checked.',
        quiz: [
          {
            id: 'sec-1-q1',
            prompt: 'Which parameter identifies a specific service such as HTTPS or DNS in an extended ACL?',
            options: ['VLAN ID', 'Destination TCP/UDP Port', 'MAC OUI', 'Optical dBm'],
            correctIndex: 1,
            explanation: 'Extended ACLs match Layer 3 IPs, protocol, and Layer 4 TCP/UDP ports.',
          },
        ],
      },
      {
        id: 'sec-2-firewall',
        title: 'Stateful Firewalls, DMZ Zones & NGFW Policy',
        summary: 'Separate Inside, DMZ, and Untrusted zones with least-privilege firewall rules.',
        durationMinutes: 22,
        contentType: 'interactive-diagram',
        objectives: [
          'Architect Inside -> DMZ -> Outside firewall zones safely',
          'Isolate public-facing web/DNS servers in a DMZ away from internal LAN hosts',
        ],
        heading1: 'Least-Privilege Zone Architecture',
        body1:
          'Never expose internal LAN servers directly to the public Internet. Place public HTTP/FTP/DNS servers in a dedicated DMZ interface on your Firewall/NGFW. Permit Outside -> DMZ only on explicit web ports, permit Inside -> Outside/DMZ as needed, and block Outside -> Inside and DMZ -> Inside initiated flows.',
        takeaways1: [
          'If a public DMZ web server is compromised, zone isolation blocks lateral movement into Inside LAN.',
          'Combine firewall policies with router/switch VLAN isolation.',
        ],
        diagramType: 'firewall-zones',
        diagramTitle: '3-Zone Perimeter Firewall (Inside / DMZ / Outside)',
        diagramCaption: 'Untrusted traffic may reach DMZ servers on approved ports while Inside LAN remains isolated.',
        heading2: 'Sample Zone Policy Table',
        body2: 'Verify directional firewall ACLs on the security appliance.',
        codeExample: `Policy-1 (Outside->DMZ):  PERMIT TCP any -> 172.16.50.10:80,443
Policy-2 (Inside->Any):   PERMIT IP 10.10.0.0/24 -> any
Policy-3 (Outside->In):   DENY IP any -> 10.10.0.0/24`,
        exercisePrompt: 'Why are public web servers placed in a DMZ rather than inside the main employee LAN?',
        exerciseOptions: [
          'To give web servers faster Gigabit ports',
          'To contain compromise by blocking DMZ-initiated connections toward sensitive Inside LAN hosts',
          'Because HTTP only runs on DMZ interfaces',
          'To eliminate DNS servers',
        ],
        exerciseAnswer: 'To contain compromise by blocking DMZ-initiated connections toward sensitive Inside LAN hosts',
        exerciseHint: 'Think defense-in-depth / lateral movement containment.',
        exerciseExplanation: 'Zone isolation prevents external attackers who breach a public server from accessing internal subnets.',
        quiz: [
          {
            id: 'sec-2-q1',
            prompt: 'Which security appliance monitors traffic passively and alerts without dropping packets inline?',
            options: ['IDS (Intrusion Detection System)', 'IPS (Intrusion Prevention System)', 'Layer 3 Switch', 'NAT Gateway'],
            correctIndex: 0,
            explanation: 'IDS inspects mirrored traffic out-of-band; IPS/NGFW sits inline to actively block threats.',
          },
        ],
      },
      {
        id: 'sec-3-vpn',
        title: 'VPN Gateways & Encrypted Site-to-Site Connectivity',
        summary: 'Protect branch-to-HQ traffic across untrusted WAN links using encrypted IPsec VPN boundaries.',
        durationMinutes: 16,
        contentType: 'reading',
        objectives: [
          'Understand encapsulation of private subnets inside encrypted WAN tunnels',
          'Distinguish VPN encryption/authentication from plaintext NAT routing',
        ],
        heading1: 'Securing Traffic Over Untrusted Transit',
        body1:
          'VPN Gateways establish encrypted tunnels (IPsec / WireGuard / TLS) between branch offices and HQ across public ISP circuits, preserving confidentiality, integrity (HMAC/AEAD), and peer authentication while routing private RFC 1918 subnets end-to-end.',
        takeaways1: [
          'VPNs protect confidentiality over public transit; ACLs still control what traffic is allowed inside the tunnel.',
          'Always account for encapsulation overhead when setting tunnel MTU.',
        ],
        heading2: 'Branch-to-HQ Tunnel Topology',
        body2: 'Bypass NAT for encrypted site-to-site traffic between private branch and HQ prefixes.',
        codeExample: `HQ-VPN-GW (10.1.0.0/16) <=== Encrypted IPsec WAN Tunnel ===> Branch-VPN-GW (10.2.0.0/16)`,
        exercisePrompt: 'Why do site-to-site VPNs normally exempt tunnel-bound private traffic from outbound Internet NAT?',
        exerciseOptions: [
          'To preserve original private HQ/Branch source and destination IPs inside the encrypted payload',
          'Because NAT only supports UDP',
          'Because VPNs do not use IP addresses',
          'To disable routing tables',
        ],
        exerciseAnswer: 'To preserve original private HQ/Branch source and destination IPs inside the encrypted payload',
        exerciseHint: 'Both offices want direct private-to-private routing across the tunnel.',
        exerciseExplanation: 'NAT exemption keeps original private subnet IPs intact across the tunnel.',
        quiz: [
          {
            id: 'sec-3-q1',
            prompt: 'Which device model is dedicated to terminating encrypted remote-access and site-to-site tunnels?',
            options: ['Unmanaged Switch', 'VPN Gateway', 'Passive Splitter', 'Print Server'],
            correctIndex: 1,
            explanation: 'VPN Gateways handle cryptographic key exchange and tunnel encapsulation.',
          },
        ],
      },
    ],
  }),

  // 11. ISP Networking
  buildCourse({
    id: 'course-isp-networking',
    slug: 'isp-networking',
    title: 'ISP Networking',
    description:
      'Design scalable carrier hierarchies spanning Peering/Transit, ISP Core (P), BNG/Edge routers, Aggregation rings, and subscriber access networks.',
    difficulty: 'specialist',
    category: 'Service Provider',
    estimatedHours: 3.5,
    prerequisites: ['Dynamic Routing', 'Network Services'],
    lessons: [
      {
        id: 'isp-1-hierarchy',
        title: 'ISP Core, Edge (BNG), Aggregation & Access Layers',
        summary: 'Separate high-speed core transport from subscriber policy and access termination.',
        durationMinutes: 22,
        contentType: 'interactive-diagram',
        objectives: [
          'Map subscriber packets from CPE through Access/OLT, Aggregation, Edge, and Core',
          'Assign /30 point-to-point transport links vs subscriber pools',
        ],
        heading1: 'Service Provider Hierarchy',
        body1:
          'Carriers scale to hundreds of thousands of subscribers by keeping the ISP Core clean and stateless—forwarding high-speed 10G/100G MPLS/IP traffic—while terminating subscriber VLANs, PPPoE/DHCP sessions, QoS shaping, and CGNAT/NAT at the Edge / BNG layer.',
        takeaways1: [
          'ISP Core (P) routers should avoid per-subscriber state and carry only backbone loopbacks & peering links.',
          'Aggregation switches multiplex multiple OLTs or Metro Ethernet POPs into redundant Core uplinks.',
        ],
        diagramType: 'isp-hierarchy',
        diagramTitle: 'Service Provider Core-Edge-Aggregation-Access Hierarchy',
        diagramCaption: 'Hierarchical carrier architecture scales routing state separately from subscriber density.',
        heading2: 'Carrier Interconnect Addressing',
        body2: 'Verify /30 transit interfaces and customer loopback/LAN routing across ISP hops.',
        codeExample: `ISP-Core:      Gi0/0 10.254.0.1/30  <-->  ISP-Edge Gi0/0 10.254.0.2/30
ISP-Edge:      Gi0/1 100.64.10.1/24 (Subscriber Pool / CGNAT)
Agg-Switch:    TenGi0/1 (Trunk VLANs 100, 200 -> OLT)`,
        exercisePrompt: 'Where do ISPs typically enforce subscriber bandwidth rate-limiting, IP assignment, and NAT/CGNAT?',
        exerciseOptions: [
          'Inside Passive Optical Splitters',
          'At the BNG / Edge Router and Access OLT service-port boundary',
          'On the Internet Root DNS servers',
          'Inside the transit fiber patch panel',
        ],
        exerciseAnswer: 'At the BNG / Edge Router and Access OLT service-port boundary',
        exerciseHint: 'Core routers focus purely on high-speed forwarding.',
        exerciseExplanation: 'Subscriber policy, DHCP/PPPoE, and NAT live at the BNG/Edge and OLT access boundaries.',
        quiz: [
          {
            id: 'isp-1-q1',
            prompt: 'Which IPv4 block (RFC 6598) is reserved specifically for ISP Carrier-Grade NAT (CGNAT)?',
            options: ['192.168.0.0/16', '100.64.0.0/10', '169.254.0.0/16', '224.0.0.0/4'],
            correctIndex: 1,
            explanation: 'RFC 6598 allocates 100.64.0.0/10 (100.64.0.0–100.127.255.255) for shared CGNAT address space.',
          },
        ],
      },
      {
        id: 'isp-2-vlans',
        title: 'Subscriber VLAN Models (C-VLAN vs S-VLAN)',
        summary: 'Isolate residential and enterprise tenants across shared metro aggregation switches.',
        durationMinutes: 18,
        contentType: 'reading',
        objectives: [
          'Design per-service VLANs (Internet HSI, VoIP, IPTV, Management)',
          'Prevent subscriber-to-subscriber Layer 2 broadcast leakage',
        ],
        heading1: 'Multi-Service Carrier VLAN Allocation',
        body1:
          'Service providers separate subscriber traffic classes using dedicated VLANs—for instance, VLAN 100 for High-Speed Internet (HSI), VLAN 200 for VoIP, VLAN 300 for IPTV multicast, and VLAN 400 for OLT/ONU TR-069/OMCI management.',
        takeaways1: [
          'VLAN isolation at access switches & OLTs prevents ARP spoofing between neighboring subscribers.',
          'OLT GEM ports map customer VLANs cleanly onto Aggregation trunk uplinks.',
        ],
        heading2: 'Typical FTTH Service VLAN Plan',
        body2: 'Separate customer Internet, voice, and management domains.',
        codeExample: `VLAN 100 -> HSI-Internet (PPPoE / DHCP)
VLAN 200 -> Carrier-VoIP
VLAN 300 -> IPTV-Stream
VLAN 999 -> OLT/ONT-Management`,
        exercisePrompt: 'Why do ISPs map Internet, VoIP, and OLT Management onto separate VLANs?',
        exerciseOptions: [
          'Because GPON fiber only carries one IP address',
          'For traffic isolation, QoS prioritization, and security separation between subscriber and control planes',
          'To increase optical transmitter power',
          'To bypass optical splitters',
        ],
        exerciseAnswer: 'For traffic isolation, QoS prioritization, and security separation between subscriber and control planes',
        exerciseHint: 'Subscribers must never access ISP management VLANs directly.',
        exerciseExplanation: 'Separating management and subscriber VLANs protects carrier infrastructure and allows QoS per service.',
        quiz: [
          {
            id: 'isp-2-q1',
            prompt: 'Which mechanism ensures Customer A cannot sniff Customer B’s ARP broadcasts on a shared aggregation switch?',
            options: [
              'Using a hub',
              'Dedicated per-customer/service VLANs and port isolation',
              'Disabling routing',
              'Shortening Cat6 cables',
            ],
            correctIndex: 1,
            explanation: 'VLAN isolation and L2 split-horizon/port isolation keep subscriber traffic segregated.',
          },
        ],
      },
      {
        id: 'isp-3-redundancy',
        title: 'Peering, Redundancy & End-to-End Verification',
        summary: 'Trace multi-hop carrier reachability from customer CPE up to Internet peering nodes.',
        durationMinutes: 18,
        contentType: 'cli-drill',
        objectives: [
          'Verify end-to-end routing symmetry across Core, Edge, and Access routers',
          'Run hop-by-hop traceroute diagnostics across ISP topologies',
        ],
        heading1: 'Carrier Path Diagnostics',
        body1:
          'When diagnosing subscriber outages, work systematically from the core outward or customer inward: verify customer CPE -> ONU/ONT -> OLT -> Aggregation -> Edge/BNG -> Core -> Internet Peering.',
        takeaways1: [
          'Confirm both forward default route on Edge and return routes on Core.',
          'Check physical optical/copper links before assuming BGP/static failures.',
        ],
        heading2: 'End-to-End ISP Verification CLI',
        body2: 'Verify Core-to-Edge transit and customer return routes.',
        codeExample: `ISP-Core# show ip route 100.64.10.0
  S  100.64.10.0/24 via 10.254.0.2
ISP-Core# ping 100.64.10.1
  Success rate is 100 percent (4/4)`,
        exercisePrompt: 'A subscriber home router can ping the ISP Edge BNG, and ISP Edge can ping the Internet server, yet the subscriber cannot ping the Internet server. What is the likeliest cause?',
        exerciseOptions: [
          'The home router needs a fiber cable',
          'ISP Edge lacks NAT/return route advertisement to the Internet/Core for the subscriber subnet',
          'The ONT laser wavelength is 850 nm',
          'Ethernet FCS failed',
        ],
        exerciseAnswer: 'ISP Edge lacks NAT/return route advertisement to the Internet/Core for the subscriber subnet',
        exerciseHint: 'Both half-paths work individually, pointing to missing return routing or NAT.',
        exerciseExplanation: 'Without NAT or a return static/dynamic route on the Core/Internet router for the subscriber prefix, replies cannot return.',
        quiz: [
          {
            id: 'isp-3-q1',
            prompt: 'Which tool prints each router IP hop between a subscriber PC and an Internet destination?',
            options: ['arp -a', 'traceroute', 'nslookup', 'show vlan'],
            correctIndex: 1,
            explanation: 'Traceroute reveals every Layer 3 hop along the path.',
          },
        ],
      },
    ],
  }),

  // 12. Fiber Optics
  buildCourse({
    id: 'course-fiber-optics',
    slug: 'fiber-optics',
    title: 'Fiber Optics',
    description:
      'Master light propagation in Single-Mode vs Multi-Mode fiber, decibel (dB/dBm) calculations, attenuation rates by wavelength, connectors, splices, and OTDR fault analysis.',
    difficulty: 'professional',
    category: 'Optical Engineering',
    estimatedHours: 3.5,
    prerequisites: ['Network Devices'],
    lessons: [
      {
        id: 'fo-1-modes',
        title: 'Single-Mode vs. Multi-Mode & Wavelengths',
        summary: 'Compare 9/125 um OS2 SMF against 50/125 um OM3/OM4 MMF and select 1310/1490/1550 nm optics.',
        durationMinutes: 18,
        contentType: 'reading',
        objectives: [
          'Contrast core diameters, modal dispersion, and reach of SMF vs MMF',
          'Match 1310 nm, 1490 nm, and 1550 nm windows to attenuation rates',
        ],
        heading1: 'Optical Waveguides & Transmission Windows',
        body1:
          'Single-Mode Fiber (SMF, 9 um core) carries a single axial mode of laser light, eliminating modal dispersion and enabling tens of kilometers of reach. Multi-Mode Fiber (MMF, 50/62.5 um core) supports multiple paths over shorter high-speed data-center links (up to 300–550 m).',
        takeaways1: [
          'Typical SMF attenuation: ~0.35 dB/km at 1310 nm, ~0.25 dB/km at 1490 nm, ~0.22 dB/km at 1550 nm.',
          'Never connect SMF patch cords directly to MMF transceivers due to severe core-mismatch loss.',
        ],
        heading2: 'Standard Attenuation Reference',
        body2: 'Compute fiber span loss directly from distance (km) multiplied by dB/km.',
        codeExample: `1310 nm Upstream SMF:   0.35 dB/km  (10 km -> 3.50 dB)
1490 nm Downstream SMF: 0.25 dB/km  (10 km -> 2.50 dB)
1550 nm RF Overlay SMF: 0.22 dB/km  (10 km -> 2.20 dB)`,
        exercisePrompt: 'Why does Single-Mode Fiber support 20+ km distances while Multi-Mode Fiber tops out around a few hundred meters at 10 Gbps?',
        exerciseOptions: [
          'SMF uses thicker glass cores',
          'SMF eliminates modal dispersion by propagating only one fundamental light mode',
          'MMF cables cannot use LC connectors',
          'SMF operates using electrical signals',
        ],
        exerciseAnswer: 'SMF eliminates modal dispersion by propagating only one fundamental light mode',
        exerciseHint: 'Multiple rays bouncing at different angles arrive at different times (modal dispersion).',
        exerciseExplanation: 'Single-mode 9 um cores prevent pulse spreading caused by multiple propagation angles.',
        quiz: [
          {
            id: 'fo-1-q1',
            prompt: 'Which wavelength exhibits lower intrinsic attenuation on OS2 single-mode fiber?',
            options: ['850 nm MMF', '1310 nm', '1490 nm', '1550 nm'],
            correctIndex: 3,
            explanation: '1550 nm sits near silica glass’s lowest loss window (~0.20–0.22 dB/km).',
          },
        ],
      },
      {
        id: 'fo-2-db-dbm',
        title: 'Optical Power Math: dBm, dB & mW Conversions',
        summary: 'Convert logarithmic dBm power to milliwatts and combine gains/losses cleanly.',
        durationMinutes: 22,
        contentType: 'reading',
        objectives: [
          'Apply P(dBm) = 10 * log10(P_mW) and P(mW) = 10^(P_dBm/10)',
          'Distinguish absolute power (dBm) from relative loss/gain (dB)',
        ],
        heading1: 'Why Optical Engineers Calculate in Decibels',
        body1:
          'Optical transceivers span huge dynamic ranges—from +5 dBm (~3.16 mW) at an OLT transmitter down to -28 dBm (~0.00158 mW) at an ONU receiver. Logarithmic decibels turn multiplication/division into simple addition and subtraction: Rx (dBm) = Tx (dBm) - Total Loss (dB).',
        takeaways1: [
          '0 dBm equals exactly 1.0 mW; +3 dBm doubles power (~2 mW); -3 dB halves power.',
          '-10 dB reduces power by 10x; -20 dB reduces power by 100x.',
        ],
        heading2: 'Decibel Calculation Walkthrough',
        body2: 'Trace Tx power through connectors, splices, fiber, and splitters.',
        codeExample: `OLT Tx Power:         +3.50 dBm  (2.24 mW)
1:8 Splitter Loss:   -10.50 dB
6 km @ 0.25 dB/km:    -1.50 dB
4 Connectors @ 0.5:   -2.00 dB
4 Splices @ 0.1:      -0.40 dB
Safety Margin:        -2.00 dB
------------------------------
Total Loss:           16.40 dB
ONU Rx Power:        -12.90 dBm  (0.051 mW)`,
        exercisePrompt: 'An optical signal enters a 3 dB splitter at +6 dBm. Ignoring connector loss, what power exits each of the two output legs?',
        exerciseOptions: ['+3 dBm', '0 dBm', '+2 dBm', '+9 dBm'],
        exerciseAnswer: '+3 dBm',
        exerciseHint: 'Subtract 3 dB relative loss from +6 dBm absolute power.',
        exerciseExplanation: '+6 dBm - 3 dB = +3 dBm (power splits from ~4 mW to ~2 mW per leg).',
        quiz: [
          {
            id: 'fo-2-q1',
            prompt: 'How many milliwatts equal 0 dBm?',
            options: ['0 mW', '0.5 mW', '1.0 mW', '10.0 mW'],
            correctIndex: 2,
            explanation: '10 * log10(1 mW) = 0 dBm.',
          },
        ],
      },
      {
        id: 'fo-3-splices',
        title: 'Connectors, Splices, Bend Radius & Fault Testing',
        summary: 'Minimize insertion loss and locate fiber cuts, macrobends, and dirty ferrules.',
        durationMinutes: 18,
        contentType: 'reading',
        objectives: [
          'Account for typical fusion splice (0.1 dB) vs mated connector (0.5 dB) budgets',
          'Use optical power meters and OTDR principles to pinpoint breaks',
        ],
        heading1: 'Insertion Loss Budget & Physical Hygiene',
        body1:
          'Contaminated SC/APC or LC/UPC ferrules, tight macrobends below minimum bend radius, and poor mechanical splices cause sharp attenuation spikes or back-reflection (ORL). Use SC/APC (angled 8-degree green) connectors in GPON to minimize back-reflection.',
        takeaways1: [
          'Fusion splices typically add 0.05–0.10 dB; mated connectors add 0.30–0.50 dB.',
          '1550/1490 nm longer wavelengths attenuate MORE sharply on tight macrobends than 1310 nm.',
        ],
        heading2: 'Diagnosing High Attenuation Spikes',
        body2: 'Compare expected theoretical span loss against live optical power meter measurements.',
        codeExample: `Expected ONU Rx: -19.2 dBm  |  Measured ONU Rx: -29.8 dBm
Excess Loss:     10.6 dB  -> Inspect patch cord macrobend & clean SC/APC ferrules.`,
        exercisePrompt: 'Which type of GPON connector (usually green) reduces optical back-reflection via an 8-degree angled polish?',
        exerciseOptions: ['SC/UPC', 'LC/PC', 'SC/APC', 'ST/MMF'],
        exerciseAnswer: 'SC/APC',
        exerciseHint: 'APC stands for Angled Physical Contact.',
        exerciseExplanation: 'SC/APC’s 8-degree end-face reflects light into the cladding rather than straight back toward the laser.',
        quiz: [
          {
            id: 'fo-3-q1',
            prompt: 'Typical fusion splice loss used in FTTH engineering budgets is approximately:',
            options: ['0.1 dB per splice', '1.5 dB per splice', '3.0 dB per splice', '10.0 dB per splice'],
            correctIndex: 0,
            explanation: 'Arc-fusion splicing typically achieves 0.05–0.10 dB insertion loss.',
          },
        ],
      },
    ],
  }),

  // 13. GPON and FTTH
  buildCourse({
    id: 'course-gpon-ftth',
    slug: 'gpon-ftth',
    title: 'GPON and FTTH',
    description:
      'Architect ITU-T G.984 Fiber-to-the-Home Optical Distribution Networks: OLT, passive splitters, FDB, ONU/ONT provisioning, PLOAM/OMCI concepts, and optical budgets.',
    difficulty: 'specialist',
    category: 'Optical Engineering',
    estimatedHours: 4.5,
    prerequisites: ['Fiber Optics', 'ISP Networking'],
    lessons: [
      {
        id: 'gp-1-odn',
        title: 'End-to-End GPON ODN Architecture',
        summary: 'Trace physical light and Ethernet paths from ISP Core and OLT through splitters and FAT/FDB to ONUs.',
        durationMinutes: 22,
        contentType: 'interactive-diagram',
        objectives: [
          'Trace downstream 1490 nm broadcast vs upstream 1310 nm TDMA framing',
          'Map Feeder, Distribution, and Drop fiber segments via Splitters & FAT/FDB closures',
        ],
        heading1: 'Point-to-Multipoint Passive Optical Networking',
        body1:
          'GPON achieves high fiber efficiency by sharing one OLT PON port (2.488 Gbps downstream / 1.244 Gbps upstream) across up to 32, 64, or 128 subscribers using purely passive optical splitters requiring zero field electrical power. Downstream frames broadcast at 1490 nm (encrypted per ONU), while ONUs transmit upstream at 1310 nm in OLT-assigned TDMA time slots.',
        takeaways1: [
          'Topology chain: ISP Core -> Agg Switch -> OLT -> Feeder Fiber -> Splitter -> Distribution -> FAT/FDB -> Drop -> ONU/ONT -> Home Router.',
          'Ranging compensates for differing fiber distances so upstream TDMA bursts never collide.',
        ],
        diagramType: 'gpon-odn',
        diagramTitle: 'End-to-End GPON Optical Distribution Network (ODN)',
        diagramCaption: 'Passive splitters divide optical power from CO OLT to subscriber ONUs without powered field electronics.',
        heading2: 'GPON Physical & Logical Mapping',
        body2: 'Inspect downstream vs upstream wavelength and bandwidth limits.',
        codeExample: `Downstream: 1490 nm · 2.488 Gbps TDM Broadcast (AES-128 encrypted per ONU)
Upstream:   1310 nm · 1.244 Gbps TDMA Bursts (OLT Grant/BWMap scheduled)
RF Video:   1550 nm (Optional overlay)`,
        exercisePrompt: 'How do multiple ONUs sharing one passive optical splitter avoid transmitting at the exact same moment on 1310 nm upstream?',
        exerciseOptions: [
          'By using CSMA/CD collision detection',
          'The OLT measures ranging delay and assigns strict TDMA transmission time slots to each ONU',
          'Each ONU picks a different 2.4 GHz channel',
          'Splitters buffer Ethernet frames in RAM',
        ],
        exerciseAnswer: 'The OLT measures ranging delay and assigns strict TDMA transmission time slots to each ONU',
        exerciseHint: 'Passive splitters contain zero active electronics or buffers.',
        exerciseExplanation: 'OLT TDMA scheduling + ranging ensures non-overlapping upstream optical bursts.',
        quiz: [
          {
            id: 'gp-1-q1',
            prompt: 'Which wavelength carries GPON downstream user data from OLT to ONUs?',
            options: ['850 nm', '1310 nm', '1490 nm', '1625 nm'],
            correctIndex: 2,
            explanation: 'ITU-T G.984 uses 1490 nm downstream and 1310 nm upstream.',
          },
        ],
      },
      {
        id: 'gp-2-provisioning',
        title: 'OLT Discovery, Serial Authorization, PLOAM & OMCI',
        summary: 'Walk through the 9-step ONU registration, profile binding, T-CONT/GEM allocation, and VLAN service mapping.',
        durationMinutes: 25,
        contentType: 'cli-drill',
        objectives: [
          'Authorize discovered ONU serial numbers cleanly on OLT PON ports',
          'Explain conceptually what PLOAM (Layer 1/2 ranging/SN) and OMCI (Layer 2+ service config) accomplish',
        ],
        heading1: 'Conceptual PLOAM vs. OMCI Control Planes',
        body1:
          'When an ONU powers up on a PON port, two control protocols bring it online: (1) PLOAM (Physical Layer Operations, Administration and Maintenance) handles serial number discovery, ranging, encryption key exchange, and PON link state; (2) OMCI (ONU Management and Control Interface) provisions T-CONTs, GEM ports, Ethernet UNI ports, and subscriber VLANs. Note: NetVerse Lab GPON Studio provides an educational simulation of these workflows rather than a full binary vendor stack.',
        takeaways1: [
          'Unauthorized ONUs remain visible in discovery lists without forwarding subscriber traffic.',
          'Provisioning binds Line Profile (T-CONT/GEM), Bandwidth Profile (DBA SLA), Service Profile (UNI/LAN), and VLAN mapping.',
        ],
        heading2: '9-Step Educational OLT Provisioning Sequence',
        body2: 'Follow this end-to-end sequence in GPON Studio and Lab 23.',
        codeExample: `1. Connect OLT -> Splitter -> FDB -> ONU physical fiber
2. Discover unprovisioned ONU Serial Number (e.g. NVSL48A102F1)
3. Authorize ONU Serial Number on GPON0/1
4. Assign Line Profile (T-CONT 1 / GEM 128)
5. Assign Bandwidth Profile (e.g. 500M-Down / 250M-Up)
6. Assign Service Profile (4xGE-ONT-HSI)
7. Map Subscriber Service VLAN (VLAN 100)
8. Bring ONU Operational State UP
9. Verify End-to-End Connectivity (Ping / Traceroute)`,
        exercisePrompt: 'An ONU shows strong optical Rx power (-18.5 dBm) on GPON0/1, yet subscriber data fails because its serial number is not authorized on the OLT. Which step resolves this?',
        exerciseOptions: [
          'Replace the 1:8 splitter with 1:32',
          'Authorize and register the ONU Serial Number and bind its Line/Service/VLAN profiles on the OLT',
          'Increase feeder fiber distance to 15 km',
          'Shut down the OLT uplink port',
        ],
        exerciseAnswer: 'Authorize and register the ONU Serial Number and bind its Line/Service/VLAN profiles on the OLT',
        exerciseHint: 'Optical physical layer works; logical OLT registration/profile mapping is missing.',
        exerciseExplanation: 'Authorizing the ONU serial and binding its profiles unlocks service forwarding.',
        quiz: [
          {
            id: 'gp-2-q1',
            prompt: 'Which GPON control mechanism configures subscriber Ethernet UNI ports, GEM-to-VLAN mapping, and bridge rules after ranging completes?',
            options: ['ARP', 'OMCI', 'RIP', 'DHCPv6'],
            correctIndex: 1,
            explanation: 'OMCI configures higher-layer ONU services (ports, VLANs, T-CONTs, GEM mappings).',
          },
        ],
      },
      {
        id: 'gp-3-budget',
        title: 'ITU-T G.984 Optical Power Budgets & Troubleshooting',
        summary: 'Verify Class B+ / C+ optical margins and diagnose fiber cuts, high attenuation, wrong VLANs, and split ratio limits.',
        durationMinutes: 25,
        contentType: 'cli-drill',
        objectives: [
          'Calculate end-to-end Total Optical Loss, ONU Rx Power, and Optical Margin',
          'Classify links cleanly into Pass, Warning (low margin), or Fail (out of sensitivity/overload)',
        ],
        heading1: 'Engineering Class B+ and Class C+ Optical Margins',
        body1:
          'GPON optics operate between minimum receiver sensitivity and maximum overload power. Class B+ optics support up to 28 dB ODN loss (OLT Tx ~ +1.5..+5 dBm, ONU sensitivity -27 dBm, overload -8 dBm). Class C+ extends the budget to 32 dB.',
        takeaways1: [
          'Splitter loss grows ~3.5 dB per split stage doubling: 1:2 (~3.5 dB), 1:4 (~7.2 dB), 1:8 (~10.5 dB), 1:16 (~13.8 dB), 1:32 (~17.2 dB).',
          'Always subtract a 2–3 dB safety/aging margin before approving an FTTH design.',
        ],
        heading2: 'Optical Budget Failure Example (1:32 Cascaded Split)',
        body2: 'Cascading splitters over long feeder fiber can push Rx power below -27 dBm sensitivity.',
        codeExample: `OLT Tx: +3.0 dBm | Sensitivity: -28.0 dBm | Margin Req: 3.0 dB
Loss = (18 km * 0.35 = 6.3 dB) + Splitter 1:32 (17.2 dB) + 6 Conn (3.0 dB) + 8 Splice (0.8 dB) + Safety (2.0 dB) = 29.3 dB
Predicted Rx = +3.0 - 29.3 = -26.3 dBm -> Net Margin over -28.0 = +1.7 dB (WARNING: below 3.0 dB target!)`,
        exercisePrompt: 'Why can two splitters placed in cascade (1:4 feeder followed by 1:8 distribution = 1:32 total split) fail on a 20 km run under Class B+?',
        exerciseOptions: [
          '1:32 split (~17.2 dB) + 20 km fiber + connectors/splices exceeds Class B+ 28 dB loss budget',
          'Splitters block 1490 nm light completely',
          'ONUs only work with 1:2 splitters',
          'OMCI packets cannot traverse two splitters',
        ],
        exerciseAnswer: '1:32 split (~17.2 dB) + 20 km fiber + connectors/splices exceeds Class B+ 28 dB loss budget',
        exerciseHint: 'Sum 17.2 dB + ~7 dB fiber + connectors/splices + safety margin.',
        exerciseExplanation: 'Total loss pushes ONU Rx near or below receiver sensitivity; Class C+ optics or shorter reach/smaller split is required.',
        quiz: [
          {
            id: 'gp-3-q1',
            prompt: 'What is the approximate insertion loss of a single passive 1:16 PLC optical splitter?',
            options: ['3.5 dB', '7.2 dB', '13.8 dB', '24.0 dB'],
            correctIndex: 2,
            explanation: '10*log10(16) = 12.04 dB ideal plus ~1.7 dB excess loss = ~13.8 dB.',
          },
        ],
      },
    ],
  }),
];

export function getAcademyCourseById(courseId: string): Course | undefined {
  return ACADEMY_COURSES.find((c) => c.id === courseId || c.slug === courseId);
}

export function getAcademyLessonById(lessonId: string): { course: Course; lesson: Lesson } | undefined {
  for (const course of ACADEMY_COURSES) {
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (lesson) return { course, lesson };
  }
  return undefined;
}
