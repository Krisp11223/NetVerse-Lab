import {
  getNetworkAddress,
  intToIpv4,
  ipv4ToInt,
  isValidIpv4,
  maskToCidr,
} from '../devices/deviceConfig';
import type { AclRuleEntry, Device, DeviceInterface, RoutingDecisionTrace } from '../../types';

export { getNetworkAddress, intToIpv4, ipv4ToInt, isValidIpv4, maskToCidr };

export const BROADCAST_MAC = 'FF:FF:FF:FF:FF:FF';
export const BROADCAST_IPV4 = '255.255.255.255';

export function cidrToMask(cidr: number): string {
  if (cidr <= 0) return '0.0.0.0';
  if (cidr >= 32) return '255.255.255.255';
  const bits = (0xffffffff << (32 - cidr)) >>> 0;
  return intToIpv4(bits);
}

export function getBroadcastAddress(ip: string, mask: string): string | null {
  if (!isValidIpv4(ip) || maskToCidr(mask) === null) return null;
  const net = ipv4ToInt(ip) & ipv4ToInt(mask);
  const hostMask = (~ipv4ToInt(mask)) >>> 0;
  return intToIpv4((net | hostMask) >>> 0);
}

export function isIpInSubnet(ip: string, networkOrIp: string, mask: string): boolean {
  if (!isValidIpv4(ip) || !isValidIpv4(networkOrIp) || maskToCidr(mask) === null) {
    return false;
  }
  const maskInt = ipv4ToInt(mask);
  return ((ipv4ToInt(ip) & maskInt) >>> 0) === ((ipv4ToInt(networkOrIp) & maskInt) >>> 0);
}

export function isBroadcastIpForInterface(ip: string, iface: DeviceInterface): boolean {
  if (ip === BROADCAST_IPV4) return true;
  if (!iface.ipAddress || !iface.subnetMask) return false;
  const bcast = getBroadcastAddress(iface.ipAddress, iface.subnetMask);
  return bcast === ip;
}

export function isUsableInterfaceIp(iface: DeviceInterface): boolean {
  return Boolean(
    iface.ipAddress &&
      iface.subnetMask &&
      isValidIpv4(iface.ipAddress) &&
      maskToCidr(iface.subnetMask) !== null,
  );
}

export function isInterfaceL3Active(device: Device, iface: DeviceInterface): boolean {
  if (device.powerState !== 'on') return false;
  if (iface.adminState !== 'up') return false;
  if (iface.medium === 'virtual') {
    // SVI / virtual loopback is active if admin up and device has at least one active port in that VLAN (or always up for loopback)
    if (iface.vlanId) {
      return device.interfaces.some(
        (p) =>
          p.id !== iface.id &&
          p.adminState === 'up' &&
          p.operationalState === 'up' &&
          (p.switchportMode === 'trunk'
            ? !p.trunkAllowedVlans?.length || p.trunkAllowedVlans.includes(iface.vlanId!)
            : (p.vlanId ?? 1) === iface.vlanId),
      );
    }
    return true;
  }
  return iface.operationalState === 'up';
}

export function isHostCapableRoutingDevice(device: Device): boolean {
  if (device.ipRouting === true) return true;
  if (device.ipRouting === false) return false;
  return device.category === 'router' || device.category === 'security';
}

export interface RouteLookupOutcome {
  matched: boolean;
  localDelivery: boolean;
  localInterface?: DeviceInterface;
  outInterface?: DeviceInterface;
  nextHopIp?: string;
  routeCode?: 'C' | 'L' | 'S' | 'S*';
  matchedPrefix?: string;
  matchedCidr?: number;
  blockedByDownInterface?: DeviceInterface;
  blockedByDownLinkInterface?: DeviceInterface;
  decisionTrace: RoutingDecisionTrace;
}

interface CandidateRoute {
  code: 'C' | 'L' | 'S' | 'S*';
  prefixInt: number;
  maskInt: number;
  cidr: number;
  metric: number;
  nextHopIp?: string;
  exitInterface?: DeviceInterface;
  isConnected: boolean;
  downReasonInterface?: DeviceInterface;
  linkDownInterface?: DeviceInterface;
}

export function lookupIpv4Route(
  device: Device,
  destinationIp: string,
  options?: { allowHostGateway?: boolean },
): RouteLookupOutcome {
  if (!isValidIpv4(destinationIp)) {
    return {
      matched: false,
      localDelivery: false,
      decisionTrace: {
        deviceId: device.id,
        deviceHostname: device.hostname,
        destinationIp,
        reason: `Invalid destination IPv4 address "${destinationIp}".`,
      },
    };
  }

  const destInt = ipv4ToInt(destinationIp);

  // 1. Check local interface addresses (exact match on an UP interface)
  for (const iface of device.interfaces) {
    if (!isUsableInterfaceIp(iface)) continue;
    if (iface.ipAddress === destinationIp) {
      if (device.powerState !== 'on' || iface.adminState !== 'up') {
        return {
          matched: false,
          localDelivery: false,
          blockedByDownInterface: iface,
          decisionTrace: {
            deviceId: device.id,
            deviceHostname: device.hostname,
            destinationIp,
            matchedPrefix: iface.ipAddress,
            matchedCidr: 32,
            routeCode: 'L',
            outInterfaceId: iface.id,
            outInterfaceName: iface.name,
            reason: `Destination IP ${destinationIp} belongs to ${iface.name}, which is administratively down.`,
          },
        };
      }
      if (!isInterfaceL3Active(device, iface)) {
        return {
          matched: false,
          localDelivery: false,
          blockedByDownLinkInterface: iface,
          decisionTrace: {
            deviceId: device.id,
            deviceHostname: device.hostname,
            destinationIp,
            matchedPrefix: iface.ipAddress,
            matchedCidr: 32,
            routeCode: 'L',
            outInterfaceId: iface.id,
            outInterfaceName: iface.name,
            reason: `Destination IP ${destinationIp} belongs to ${iface.name}, whose physical link is down.`,
          },
        };
      }

      return {
        matched: true,
        localDelivery: true,
        localInterface: iface,
        outInterface: iface,
        routeCode: 'L',
        matchedPrefix: iface.ipAddress,
        matchedCidr: 32,
        decisionTrace: {
          deviceId: device.id,
          deviceHostname: device.hostname,
          destinationIp,
          matchedPrefix: iface.ipAddress,
          matchedCidr: 32,
          routeCode: 'L',
          outInterfaceId: iface.id,
          outInterfaceName: iface.name,
          reason: `Matched local interface ${iface.name} (${iface.ipAddress}/32).`,
        },
      };
    }
  }

  const candidates: CandidateRoute[] = [];

  // 2. Directly connected networks
  for (const iface of device.interfaces) {
    if (!isUsableInterfaceIp(iface)) continue;
    const cidr = maskToCidr(iface.subnetMask!);
    if (cidr === null) continue;
    const maskInt = ipv4ToInt(iface.subnetMask!);
    const prefixInt = (ipv4ToInt(iface.ipAddress!) & maskInt) >>> 0;

    if (((destInt & maskInt) >>> 0) === prefixInt) {
      const adminDown = device.powerState !== 'on' || iface.adminState !== 'up';
      const linkDown = !adminDown && !isInterfaceL3Active(device, iface);
      candidates.push({
        code: 'C',
        prefixInt,
        maskInt,
        cidr,
        metric: 0,
        exitInterface: iface,
        isConnected: true,
        downReasonInterface: adminDown ? iface : undefined,
        linkDownInterface: linkDown ? iface : undefined,
      });
    }
  }

  // Resolve exit interface for a next-hop IP using active connected interfaces
  const resolveNextHopEgress = (
    nextHop: string,
    explicitExitName?: string,
  ): {
    iface?: DeviceInterface;
    downIface?: DeviceInterface;
    linkDownIface?: DeviceInterface;
  } => {
    if (explicitExitName) {
      const explicit = device.interfaces.find(
        (i) => i.name.toLowerCase() === explicitExitName.toLowerCase(),
      );
      if (explicit) {
        if (device.powerState !== 'on' || explicit.adminState !== 'up') {
          return { downIface: explicit };
        }
        if (!isInterfaceL3Active(device, explicit)) {
          return { linkDownIface: explicit };
        }
        return { iface: explicit };
      }
    }

    for (const iface of device.interfaces) {
      if (!isUsableInterfaceIp(iface)) continue;
      if (isIpInSubnet(nextHop, iface.ipAddress!, iface.subnetMask!)) {
        if (device.powerState !== 'on' || iface.adminState !== 'up') {
          return { downIface: iface };
        }
        if (!isInterfaceL3Active(device, iface)) {
          return { linkDownIface: iface };
        }
        return { iface };
      }
    }
    return {};
  };

  const routingEnabled = isHostCapableRoutingDevice(device) || options?.allowHostGateway;

  if (routingEnabled) {
    // 3. Static routes
    for (const route of device.staticRoutes ?? []) {
      if (!isValidIpv4(route.destination) || !isValidIpv4(route.subnetMask)) continue;
      const cidr = maskToCidr(route.subnetMask);
      if (cidr === null) continue;
      const maskInt = ipv4ToInt(route.subnetMask);
      const prefixInt = (ipv4ToInt(route.destination) & maskInt) >>> 0;

      if (((destInt & maskInt) >>> 0) === prefixInt) {
        const resolved = resolveNextHopEgress(route.nextHop, route.exitInterface);
        if (resolved.iface || resolved.downIface || resolved.linkDownIface) {
          candidates.push({
            code: cidr === 0 ? 'S*' : 'S',
            prefixInt,
            maskInt,
            cidr,
            metric: route.metric ?? 1,
            nextHopIp: route.nextHop,
            exitInterface: resolved.iface,
            isConnected: false,
            downReasonInterface: resolved.downIface,
            linkDownInterface: resolved.linkDownIface,
          });
        }
      }
    }

    // 4. Device default-gateway fallback (0.0.0.0/0)
    if (device.defaultGateway && isValidIpv4(device.defaultGateway)) {
      const resolved = resolveNextHopEgress(device.defaultGateway);
      if (resolved.iface || resolved.downIface || resolved.linkDownIface) {
        candidates.push({
          code: 'S*',
          prefixInt: 0,
          maskInt: 0,
          cidr: 0,
          metric: 1,
          nextHopIp: device.defaultGateway,
          exitInterface: resolved.iface,
          isConnected: false,
          downReasonInterface: resolved.downIface,
          linkDownInterface: resolved.linkDownIface,
        });
      }
    }
  }

  if (candidates.length === 0) {
    return {
      matched: false,
      localDelivery: false,
      decisionTrace: {
        deviceId: device.id,
        deviceHostname: device.hostname,
        destinationIp,
        reason: `No route to ${destinationIp} in ${device.hostname}'s routing table.`,
      },
    };
  }

  // Longest Prefix Match: highest CIDR first, connected before static, lowest metric
  candidates.sort((a, b) => {
    if (b.cidr !== a.cidr) return b.cidr - a.cidr;
    if (a.isConnected !== b.isConnected) return a.isConnected ? -1 : 1;
    return a.metric - b.metric;
  });

  // Prefer first fully operational route; if best route is down, report the exact reason
  const activeCandidate = candidates.find(
    (c) => !c.downReasonInterface && !c.linkDownInterface && c.exitInterface,
  );
  const best = activeCandidate ?? candidates[0];
  const prefixStr = intToIpv4(best.prefixInt);

  if (best.downReasonInterface) {
    return {
      matched: false,
      localDelivery: false,
      blockedByDownInterface: best.downReasonInterface,
      decisionTrace: {
        deviceId: device.id,
        deviceHostname: device.hostname,
        destinationIp,
        matchedPrefix: prefixStr,
        matchedCidr: best.cidr,
        routeCode: best.code,
        nextHopIp: best.nextHopIp,
        outInterfaceId: best.downReasonInterface.id,
        outInterfaceName: best.downReasonInterface.name,
        reason: `Matched ${best.code} ${prefixStr}/${best.cidr}, but egress interface ${best.downReasonInterface.name} is administratively down.`,
      },
    };
  }

  if (best.linkDownInterface) {
    return {
      matched: false,
      localDelivery: false,
      blockedByDownLinkInterface: best.linkDownInterface,
      decisionTrace: {
        deviceId: device.id,
        deviceHostname: device.hostname,
        destinationIp,
        matchedPrefix: prefixStr,
        matchedCidr: best.cidr,
        routeCode: best.code,
        nextHopIp: best.nextHopIp,
        outInterfaceId: best.linkDownInterface.id,
        outInterfaceName: best.linkDownInterface.name,
        reason: `Matched ${best.code} ${prefixStr}/${best.cidr}, but link on ${best.linkDownInterface.name} is down.`,
      },
    };
  }

  const outIface = best.exitInterface!;
  return {
    matched: true,
    localDelivery: false,
    outInterface: outIface,
    nextHopIp: best.nextHopIp ?? destinationIp,
    routeCode: best.code,
    matchedPrefix: prefixStr,
    matchedCidr: best.cidr,
    decisionTrace: {
      deviceId: device.id,
      deviceHostname: device.hostname,
      destinationIp,
      matchedPrefix: prefixStr,
      matchedCidr: best.cidr,
      routeCode: best.code,
      nextHopIp: best.nextHopIp ?? destinationIp,
      outInterfaceId: outIface.id,
      outInterfaceName: outIface.name,
      reason: best.isConnected
        ? `Directly connected route ${prefixStr}/${best.cidr} via ${outIface.name}.`
        : `Longest-prefix match ${best.code} ${prefixStr}/${best.cidr} via ${best.nextHopIp} (${outIface.name}).`,
    },
  };
}

export function evaluateDeviceAcl(
  device: Device,
  params: {
    direction: 'in' | 'out';
    interfaceId: string;
    protocol: 'ICMP' | 'TCP' | 'UDP';
    sourceIp: string;
    destinationIp: string;
    destinationPort?: number;
  },
): { permitted: boolean; matchedRule?: AclRuleEntry } {
  const rules = device.aclRules ?? [];
  if (rules.length === 0) return { permitted: true };

  const applicable = rules.filter((r) => {
    if (r.direction && r.direction !== params.direction) return false;
    if (r.interfaceId && r.interfaceId !== params.interfaceId) return false;
    return true;
  });

  if (applicable.length === 0) return { permitted: true };

  for (const rule of applicable) {
    if (rule.protocol !== 'any' && rule.protocol.toUpperCase() !== params.protocol) {
      continue;
    }
    if (rule.sourceNetwork && rule.sourceMask) {
      if (!isIpInSubnet(params.sourceIp, rule.sourceNetwork, rule.sourceMask)) {
        continue;
      }
    } else if (rule.sourceNetwork && rule.sourceNetwork !== params.sourceIp) {
      continue;
    }

    if (rule.destinationNetwork && rule.destinationMask) {
      if (!isIpInSubnet(params.destinationIp, rule.destinationNetwork, rule.destinationMask)) {
        continue;
      }
    } else if (rule.destinationNetwork && rule.destinationNetwork !== params.destinationIp) {
      continue;
    }

    if (
      rule.destinationPort !== undefined &&
      params.destinationPort !== undefined &&
      rule.destinationPort !== params.destinationPort
    ) {
      continue;
    }

    return { permitted: rule.action === 'permit', matchedRule: rule };
  }

  return { permitted: true };
}
