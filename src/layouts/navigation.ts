import {
  Activity,
  Cpu,
  FileText,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  LayoutTemplate,
  Network,
  PlayCircle,
  Radio,
  Settings,
  ShieldAlert,
  Trophy,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavRouteItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export interface SidebarGroup {
  id: string;
  label: string;
  items: NavRouteItem[];
}

export const TOP_NAV_LINKS: NavRouteItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workspace', label: 'Workspace', icon: Network },
  { to: '/devices', label: 'Device Library', icon: Cpu },
  { to: '/academy', label: 'Academy', icon: GraduationCap },
  { to: '/tools', label: 'Engineering Tools', icon: Wrench },
  { to: '/docs', label: 'Documentation', icon: FileText },
];

export const SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    id: 'core',
    label: 'Core',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/projects', label: 'My Projects', icon: FolderKanban },
      { to: '/workspace', label: 'Network Workspace', icon: Network },
      { to: '/devices', label: 'Device Library', icon: Cpu },
      { to: '/templates', label: 'Network Templates', icon: LayoutTemplate },
    ],
  },
  {
    id: 'engineering',
    label: 'Simulation & Optical',
    items: [
      { to: '/simulation', label: 'Simulation', icon: PlayCircle },
      { to: '/monitoring', label: 'Monitoring', icon: Activity },
      { to: '/gpon', label: 'GPON Studio', icon: Radio },
    ],
  },
  {
    id: 'academy',
    label: 'Learning & Practice',
    items: [
      { to: '/academy', label: 'Networking Academy', icon: GraduationCap },
      { to: '/labs', label: 'Guided Labs', icon: FlaskConical },
      { to: '/challenges', label: 'Challenge Mode', icon: Trophy },
      { to: '/troubleshooting', label: 'Troubleshooting Center', icon: ShieldAlert },
    ],
  },
  {
    id: 'utilities',
    label: 'Utilities & System',
    items: [
      { to: '/tools', label: 'Engineering Toolkit', icon: Wrench },
      { to: '/docs', label: 'Documentation Generator', icon: FileText },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];
