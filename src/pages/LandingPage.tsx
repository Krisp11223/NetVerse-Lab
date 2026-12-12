import {
  ArrowRight,
  BookOpen,
  Calculator,
  Cpu,
  FileText,
  FlaskConical,
  Network,
  Radio,
  Router,
  Server,
  Shield,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components';
import {
  FaqSection,
  GponDiagramPreview,
  SimulationPreview,
  TopologyIllustration,
} from '../components/landing';

const CAPABILITIES = [
  {
    index: '01.',
    title: 'Topology Architecture & Modeling',
    description:
      'Design campus LANs, routed backbones, and redundant perimeter topologies with structured interface mapping.',
    span: 'lg:col-span-2',
    to: '/workspace',
    cta: 'Open Workspace',
  },
  {
    index: '02.',
    title: 'Deterministic Packet Tracing',
    description:
      'Inspect ARP, ICMP, VLAN tagging, and routing table lookups hop by hop across every interface.',
    span: 'lg:col-span-1',
    to: '/simulation',
    cta: 'View Simulation',
  },
  {
    index: '03.',
    title: 'GPON Optical Access Engineering',
    description:
      'Model OLT uplinks, passive splitters, feeder/drop attenuation, and ONT receive sensitivity.',
    span: 'lg:col-span-1',
    to: '/gpon',
    cta: 'Open GPON Studio',
  },
  {
    index: '04.',
    title: 'Guided Labs & Fault Diagnostics',
    description:
      'Practice subnetting, routing convergence, and optical fault isolation inside reproducible lab scenarios.',
    span: 'lg:col-span-2',
    to: '/troubleshooting',
    cta: 'Troubleshooting Center',
  },
] as const;

const DEVICE_CLASSES = [
  {
    name: 'Core & Edge Routers',
    specs: 'OSPF · BGP · Static Routes · 10GbE Uplinks',
    description: 'Multi-area Layer 3 routing platforms with loopback, serial, and SFP+ interfaces.',
    icon: Router,
  },
  {
    name: 'Managed L2 / L3 Switches',
    specs: '802.1Q VLAN · STP · LACP · 24/48 Ports',
    description: 'Access and distribution switches supporting trunking, SVIs, and port-channel policies.',
    icon: Network,
  },
  {
    name: 'Perimeter Firewalls',
    specs: 'Security Zones · NAT · Stateful ACLs',
    description: 'Zone-based policy enforcement appliances for DMZ, WAN, and internal segmentation.',
    icon: Shield,
  },
  {
    name: 'GPON OLT, Splitters & ONT',
    specs: '1490nm / 1310nm · 1:8–1:64 Split · OMCI',
    description: 'Optical line terminals, passive PLC splitters, and subscriber optical network terminals.',
    icon: Radio,
  },
  {
    name: 'Servers & Endpoints',
    specs: 'DHCP · DNS · HTTP · Dual-Stack IP',
    description: 'Application hosts, authentication servers, and engineering workstations for traffic verification.',
    icon: Server,
  },
  {
    name: 'Hardware Templates',
    specs: 'Campus · Branch · ISP FTTH · DMZ',
    description: 'Pre-structured starter architectures ready for rapid customization and lab testing.',
    icon: Cpu,
  },
] as const;

const ACADEMY_TRACKS = [
  {
    title: 'Networking Foundations',
    meta: '8 Lessons · 4 Guided Labs · OSI & IPv4',
    summary: 'Master MAC learning, ARP resolution, CIDR addressing, and gateway reachability.',
  },
  {
    title: 'Switching, VLANs & Routing',
    meta: '10 Lessons · 6 Guided Labs · 802.1Q & OSPF',
    summary: 'Configure trunk links, inter-VLAN routing, spanning tree convergence, and dynamic OSPF areas.',
  },
  {
    title: 'GPON & Fiber Access Engineering',
    meta: '6 Lessons · 4 Guided Labs · ODN & Optical Budget',
    summary: 'Plan passive split ratios, calculate link attenuation, and verify ONT registration states.',
  },
  {
    title: 'Fault Isolation & Troubleshooting',
    meta: '8 Challenge Scenarios · Root-Cause Drills',
    summary: 'Diagnose duplex mismatches, misconfigured ACLs, asymmetric routes, and fiber loss faults.',
  },
] as const;

const TOOLKIT_ITEMS = [
  {
    title: 'IPv4 & VLSM Subnet Planner',
    detail: 'Calculate network boundaries, broadcast addresses, and host ranges with zero overlap.',
    icon: Calculator,
    to: '/tools',
  },
  {
    title: 'Optical Power Budget Calculator',
    detail: 'Compute end-to-end GPON downstream and upstream dBm margins across split tiers.',
    icon: Radio,
    to: '/tools',
  },
  {
    title: 'Protocol & Port Reference',
    detail: 'Quick-reference RFC ports, encapsulation headers, and administrative distances.',
    icon: Wrench,
    to: '/tools',
  },
  {
    title: 'Documentation Generator',
    detail: 'Produce structured interface tables, IP addressing plans, and topology summaries.',
    icon: FileText,
    to: '/docs',
  },
] as const;

export function LandingPage() {
  return (
    <div className="bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 lg:px-8 lg:pt-16 lg:pb-20">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-semibold tracking-wide text-sky-600 dark:text-sky-400">
                NetVerse Lab Engineering Environment
              </p>
              <h1 className="font-display text-4xl font-bold tracking-tight text-balance text-slate-900 sm:text-5xl dark:text-white leading-[1.12]">
                Build Networks. Master Connectivity.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Design, simulate, configure, and troubleshoot networks through one interactive engineering environment.
              </p>
              <p className="max-w-xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                NetVerse Lab brings enterprise topology design, packet-level visibility, GPON optical access engineering, and hands-on networking labs together in a unified workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/workspace"
                className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                <span>Start Building</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/devices"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Explore Devices</span>
              </Link>
              <Link
                to="/academy"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-sky-700 whitespace-nowrap shrink-0 hover:underline dark:text-sky-400"
              >
                <span>Explore Academy</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <TopologyIllustration />
          </div>
        </div>
      </section>

      {/* Feature Overview */}
      <section
        aria-labelledby="capabilities-heading"
        className="border-t border-slate-200 py-16 dark:border-slate-800"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-2">
            <h2
              id="capabilities-heading"
              className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white"
            >
              Built for End-to-End Network Engineering
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Every module shares a consistent device, interface, and topology model from initial architecture diagramming to fault resolution.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {CAPABILITIES.map((item) => (
              <div
                key={item.index}
                className={`${item.span} flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]`}
              >
                <div className="space-y-2.5">
                  <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400">
                    {item.index}
                  </span>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.description}
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                  <Link
                    to={item.to}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Network Simulation Section */}
      <section
        aria-labelledby="simulation-heading"
        className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-[#0F172A]/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-4 space-y-4">
              <h2
                id="simulation-heading"
                className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                Clear Visibility Into Every Hop
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Trace how frames and packets traverse switches, routers, and firewalls—validating VLAN tags, next-hop selection, and policy rules without guesswork.
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>ICMP &amp; ARP</span>
                <span aria-hidden="true">·</span>
                <span>OSPF &amp; Static Routes</span>
                <span aria-hidden="true">·</span>
                <span>802.1Q Trunks</span>
              </div>
              <div className="pt-1">
                <Link
                  to="/simulation"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
                >
                  <span>Explore Simulation Console</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-8">
              <SimulationPreview />
            </div>
          </div>
        </div>
      </section>

      {/* Device Library Preview */}
      <section
        aria-labelledby="devices-heading"
        className="border-t border-slate-200 py-16 dark:border-slate-800"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <h2
                id="devices-heading"
                className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                Structured Network Device Library
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Hardware-grounded routers, switches, firewalls, optical access nodes, and endpoints ready for topology placement.
              </p>
            </div>
            <Link
              to="/devices"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
            >
              <span>Browse Device Library</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DEVICE_CLASSES.map(({ name, specs, description, icon: Icon }) => (
              <div
                key={name}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-sky-600 dark:border-slate-800 dark:bg-slate-900 dark:text-sky-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Hardware Class
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{name}</h3>
                <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">{specs}</p>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* GPON and ISP Engineering Section */}
      <section
        aria-labelledby="gpon-heading"
        className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-[#0F172A]/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <h2
                id="gpon-heading"
                className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                GPON &amp; ISP Optical Access Engineering
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Design FTTH passive optical networks with realistic OLT transmit levels, splitter loss tiers, fiber distances, and ONT receive budget verification.
              </p>
            </div>
            <Link
              to="/gpon"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>Open GPON Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <GponDiagramPreview />
        </div>
      </section>

      {/* Academy & Practical Labs */}
      <section
        aria-labelledby="academy-heading"
        className="border-t border-slate-200 py-16 dark:border-slate-800"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <h2
                id="academy-heading"
                className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                Networking Academy &amp; Guided Labs
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Progress from addressing fundamentals to multi-area routing, optical distribution, and structured fault troubleshooting.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <Link
                to="/labs"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Guided Labs</span>
              </Link>
              <Link
                to="/academy"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-4 w-4" />
                <span>Open Academy</span>
              </Link>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {ACADEMY_TRACKS.map((track) => (
              <div
                key={track.title}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{track.meta}</p>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                  {track.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {track.summary}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Engineering Toolkit */}
      <section
        aria-labelledby="toolkit-heading"
        className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-[#0F172A]/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl space-y-2">
            <h2
              id="toolkit-heading"
              className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white"
            >
              Integrated Engineering Toolkit
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Everyday calculations and documentation utilities built directly alongside your topologies.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TOOLKIT_ITEMS.map(({ title, detail, icon: Icon, to }) => (
              <Link
                key={title}
                to={to}
                className="group rounded-xl border border-slate-200 bg-slate-50 p-5 transition-colors hover:border-sky-400 dark:border-slate-800 dark:bg-[#0B1120] dark:hover:border-sky-600"
              >
                <Icon className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-sky-700 dark:text-white dark:group-hover:text-sky-300">
                  {title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {detail}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <FaqSection />
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-12 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3">
              <BrandMark />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Build Networks. Master Connectivity.
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                NetVerse Lab is an interactive networking platform where users design network topologies, configure devices, simulate packet communication, troubleshoot failures, and learn networking through practical labs.
              </p>
            </div>

            <div className="md:col-span-7 grid grid-cols-2 gap-8 sm:grid-cols-3 text-xs">
              <div className="space-y-2.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Platform</p>
                <ul className="space-y-2 text-slate-600 dark:text-slate-400">
                  <li><Link to="/dashboard" className="hover:text-slate-900 dark:hover:text-white">Dashboard</Link></li>
                  <li><Link to="/projects" className="hover:text-slate-900 dark:hover:text-white">My Projects</Link></li>
                  <li><Link to="/workspace" className="hover:text-slate-900 dark:hover:text-white">Network Workspace</Link></li>
                  <li><Link to="/devices" className="hover:text-slate-900 dark:hover:text-white">Device Library</Link></li>
                  <li><Link to="/templates" className="hover:text-slate-900 dark:hover:text-white">Network Templates</Link></li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Engineering</p>
                <ul className="space-y-2 text-slate-600 dark:text-slate-400">
                  <li><Link to="/simulation" className="hover:text-slate-900 dark:hover:text-white">Simulation</Link></li>
                  <li><Link to="/monitoring" className="hover:text-slate-900 dark:hover:text-white">Monitoring</Link></li>
                  <li><Link to="/gpon" className="hover:text-slate-900 dark:hover:text-white">GPON Studio</Link></li>
                  <li><Link to="/tools" className="hover:text-slate-900 dark:hover:text-white">Engineering Toolkit</Link></li>
                  <li><Link to="/docs" className="hover:text-slate-900 dark:hover:text-white">Documentation Generator</Link></li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Learning &amp; System</p>
                <ul className="space-y-2 text-slate-600 dark:text-slate-400">
                  <li><Link to="/academy" className="hover:text-slate-900 dark:hover:text-white">Networking Academy</Link></li>
                  <li><Link to="/labs" className="hover:text-slate-900 dark:hover:text-white">Guided Labs</Link></li>
                  <li><Link to="/challenges" className="hover:text-slate-900 dark:hover:text-white">Challenge Mode</Link></li>
                  <li><Link to="/troubleshooting" className="hover:text-slate-900 dark:hover:text-white">Troubleshooting Center</Link></li>
                  <li><Link to="/settings" className="hover:text-slate-900 dark:hover:text-white">Settings</Link></li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-200 pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>© 2026 NetVerse Lab. All rights reserved.</span>
            <span>Build Networks. Master Connectivity.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
