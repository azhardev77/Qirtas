import type { Metadata } from 'next';
import { ContactFormClient } from '@/components/library/ContactFormClient';

export const metadata: Metadata = {
  title: 'Contact & Feedback — Qirtas',
  description:
    'Send content corrections, feedback, bug reports, or du’a requests privately to @Propheticechoes.',
};

export default function ContactPage() {
  return <ContactFormClient />;
}
