#  NetVerse Lab

### Build Networks. Master Connectivity.

**NetVerse Lab** is an interactive network engineering, simulation, and learning platform designed to help students, networking enthusiasts, and IT professionals explore network architectures, configure devices, understand connectivity, and practice real-world networking concepts in a visual environment.

Design network topologies, connect devices, configure interfaces, experiment with routing, explore GPON/FTTH infrastructure, and develop practical networking skills — all in one workspace.

---

##  Overview

NetVerse Lab brings network design, device configuration, simulation, and networking education together in a unified platform.

Inspired by professional network simulation environments, it aims to provide an accessible workspace where users can build network topologies, experiment with configurations, investigate connectivity problems, and learn networking concepts through practical exercises.

##  Key Features

###  Visual Network Workspace
- Interactive network topology editor.
- Drag-and-drop network device placement.
- Visual device connections and cable management.
- Zoom, pan, and canvas navigation.
- Network layout and topology management.

###  Network Device Library
Explore a growing collection of network equipment, including:

- Routers and switches.
- Wireless access points and controllers.
- PCs, laptops, servers, and printers.
- Firewalls and network security devices.
- ISP and GPON equipment.
- Optical splitters, OLTs, ONUs, and ONTs.
- IoT and smart networking devices.

###  Device Configuration
- Device inspection and configuration panels.
- Interface management.
- IP address and network configuration.
- Routing configuration.
- Cisco-style command-line interface concepts.

###  Network Simulation
Designed to support practical networking experiments involving:

- Ethernet communication.
- ARP and ICMP.
- IPv4 addressing and subnetting.
- Static routing.
- VLAN concepts.
- DHCP and DNS services.
- Packet inspection and troubleshooting.

Protocol support and simulation behavior depend on the implemented simulator modules.

###  GPON & FTTH Studio
Explore fiber-optic network architecture and ISP infrastructure.

- OLT, ONU, and ONT concepts.
- Optical splitter configurations.
- Fiber topology design.
- Optical power and attenuation calculations.
- GPON provisioning and troubleshooting concepts.

###  Networking Academy
A learning environment focused on practical networking knowledge.

- Networking fundamentals.
- Switching and VLANs.
- Routing and network services.
- Wireless networking.
- Network security.
- ISP and fiber-optic technologies.
- Guided networking exercises.

###  Engineering Toolkit
A collection of tools intended to simplify common networking calculations and references.

- IPv4 subnet calculator.
- CIDR and VLSM calculations.
- IP address planning.
- VLAN planning.
- Network reference tools.
- Fiber-optic loss calculations.

---

##  Technology Stack

| Technology | Purpose |
|---|---|
| React | User interface |
| TypeScript | Type safety |
| Vite | Development and production build |
| Tailwind CSS | Styling |
| Lucide React | Interface icons |
| Zustand | State management |
| Supabase | Optional authentication and cloud services |
| Gemini API | Optional AI-powered functionality |

---

##  Project Structure

```text
NetVerse-Lab/
│
├── src/
│   ├── components/
│   ├── layouts/
│   ├── pages/
│   ├── features/
│   ├── hooks/
│   ├── services/
│   ├── store/
│   ├── types/
│   └── utilities/
│
├── public/
├── server.ts
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
├── .env.example
├── .gitignore
└── README.md
```

*The directory structure may evolve as development continues.*

---

##  Getting Started

Follow these steps to run NetVerse Lab locally.

### Prerequisites

Install the following:

- [Node.js](https://nodejs.org/)
- npm (included with Node.js)
- [Git](https://git-scm.com/)
- [Visual Studio Code](https://code.visualstudio.com/) (recommended)

### 1. Clone the repository

```bash
git clone https://github.com/Krisp11223/NetVerse-Lab.git
```

### 2. Navigate to the project

```bash
cd NetVerse-Lab
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env` file in the project root.

Use `.env.example` as a reference:

```env
GEMINI_API_KEY=
APP_URL=

VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Add the appropriate credentials if you enable the corresponding integrations.

**Security:** Never expose Gemini API secrets, Supabase service-role keys, or other private credentials in frontend code or public repositories. Browser-exposed `VITE_` variables must contain public client configuration only.

### 5. Start the development server

```bash
npm run dev
```

Open the local URL displayed in your terminal.

### 6. Create a production build

```bash
npm run build
```

---

##  Environment Configuration

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Server-side Gemini API authentication |
| `APP_URL` | Application base URL |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable client key |

Optional integrations require their respective services and credentials to be configured.

---

##  Development Roadmap

NetVerse Lab is an evolving project. The following areas represent its development direction:

- [x] Initial application setup.
- [x] React and TypeScript foundation.
- [x] Initial production build.
- [ ] Complete visual topology editor.
- [ ] Expanded network device library.
- [ ] Advanced device configuration.
- [ ] Interactive packet simulation.
- [ ] Routing and switching protocols.
- [ ] GPON/FTTH simulation improvements.
- [ ] Networking Academy and guided labs.
- [ ] Engineering calculators and documentation.
- [ ] Cloud synchronization and authentication.
- [ ] Advanced troubleshooting tools.

Roadmap items are not necessarily implemented or fully verified.

---

##  Security

Security is important to the development of NetVerse Lab.

- Private credentials must remain outside version control.
- Environment files are excluded through `.gitignore`.
- Supabase database access should use appropriate Row Level Security policies.
- Server-side API credentials must never be exposed to browser clients.
- User data should be protected through appropriate authentication and authorization controls.

---

##  Contributing

Contributions, suggestions, and improvements are welcome.

If you would like to contribute:

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Test your changes.
5. Submit a pull request.

Please describe the purpose of your changes and include relevant testing information.

---

##  Project Information

**Project:** NetVerse Lab  
**Category:** Network Engineering & Educational Software  
**Platform:** Web Application  
**Primary Technologies:** React, TypeScript, Vite

**Developer:** Muhammad Qasim

---

##  License

No open-source license has currently been assigned to this repository. All rights are reserved by the copyright holder unless a license is added.

---

<p align="center">

###  NetVerse Lab

**Build Networks. Master Connectivity.**

*Explore. Configure. Simulate. Learn.*

</p>