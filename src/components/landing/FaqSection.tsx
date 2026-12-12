import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../utilities';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-topologies',
    question: 'What types of networks can I model in NetVerse Lab?',
    answer:
      'NetVerse Lab supports campus LANs, multi-router OSPF/BGP enterprise topologies, firewall perimeter designs, and ISP fiber-to-the-home (FTTH) GPON architectures with OLT, splitter, and ONT nodes.',
  },
  {
    id: 'faq-gpon',
    question: 'How does GPON Studio differ from standard Ethernet simulation?',
    answer:
      'GPON Studio models passive optical distribution networks (ODNs), including feeder and drop fiber attenuation, split ratios (1:8 through 1:64), wavelength multiplexing, and optical power margins alongside Ethernet switching.',
  },
  {
    id: 'faq-learning',
    question: 'Is NetVerse Lab suitable for both students and practicing engineers?',
    answer:
      'Yes. Guided Labs and the Networking Academy provide structured step-by-step exercises for learners, while the Workspace, Troubleshooting Center, and Engineering Toolkit support rapid prototyping and verification for working engineers.',
  },
  {
    id: 'faq-theme',
    question: 'Does my workspace theme preference persist across sessions?',
    answer:
      'Yes. Switching between Dark, Light, and System themes persists locally and applies consistently across both the public overview and the engineering workspace shell.',
  },
  {
    id: 'faq-browser',
    question: 'Does NetVerse Lab require installing desktop software?',
    answer:
      'No desktop installation is required. NetVerse Lab runs directly in modern desktop, tablet, and mobile web browsers.',
  },
];

export function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  return (
    <section aria-labelledby="faq-heading" className="border-t border-slate-200 py-16 dark:border-slate-800">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 space-y-2">
          <h2
            id="faq-heading"
            className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white"
          >
            Frequently Asked Questions
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Common technical and workflow questions about the NetVerse Lab environment.
          </p>
        </div>

        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500 dark:text-slate-100 dark:hover:bg-slate-800/40"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150',
                      isOpen && 'rotate-180 text-sky-600 dark:text-sky-400',
                    )}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
